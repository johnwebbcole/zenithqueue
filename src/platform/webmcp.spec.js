import { describe, expect, test, vi } from 'vitest'
import { hasWebMcp, offerTools } from './webmcp.js'

const settle = () => new Promise((done) => setTimeout(done))

/** @type {import('./webmcp.js').OfferedTool[]} */
const tools = [
  {
    name: 'look',
    title: 'Look',
    description: 'Looks.',
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    effect: 'none',
    trust: 'untrusted',
    execute: async () => ({ ok: true }),
  },
  {
    name: 'change',
    title: 'Change',
    description: 'Changes.',
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    effect: 'modifies',
    trust: 'trusted',
    execute: async () => ({ ok: true }),
  },
]

/** A browser of each shape, holding the tools registered and not yet aborted. */
function browsers() {
  /** @type {Map<string, any>} */
  const held = new Map()
  const hold = (/** @type {any} */ tool, /** @type {AbortSignal} */ signal) => {
    if (held.has(tool.name)) throw new Error('InvalidStateError')
    held.set(tool.name, tool)
    signal.addEventListener('abort', () => held.delete(tool.name))
  }
  const draft = { toolManager: { registerTool: vi.fn(async (/** @type {any} */ tool) => hold(tool, tool.signal)) } }
  const chrome = {
    document: {
      modelContext: { registerTool: vi.fn(async (/** @type {any} */ tool, /** @type {any} */ { signal }) => hold(tool, signal)) },
    },
  }
  return { held, draft, chrome }
}

describe('finding WebMCP', () => {
  test('in neither shape, there is none, and offering tools does nothing', () => {
    for (const scope of [{}, { document: {} }, { toolManager: {} }]) {
      expect(hasWebMcp(scope)).toBe(false)
      expect(() => offerTools(tools, { scope })()).not.toThrow()
    }
  })
  test('is found in the draft’s shape and in Chrome’s', () => {
    const { draft, chrome } = browsers()
    expect(hasWebMcp(draft)).toBe(true)
    expect(hasWebMcp(chrome)).toBe(true)
  })
})

describe.each(/** @type {const} */ (['draft', 'chrome']))('offering tools in the %s shape', (shape) => {
  test('registers each once, takes all back when stopped, and can start again', async () => {
    const { held, [shape]: scope } = browsers()
    const stop = offerTools(tools, { scope })
    await settle()
    expect([...held.keys()]).toEqual(['look', 'change'])
    stop()
    expect(held.size).toBe(0)
    offerTools(tools, { scope })
    await settle()
    expect(held.size).toBe(2)
  })
  test('a refusal, thrown or promised, is reported once and keeps the rest', async () => {
    const { held, [shape]: scope } = browsers()
    const manager = 'toolManager' in scope ? scope.toolManager : scope.document.modelContext
    manager.registerTool.mockImplementationOnce(() => {
      throw new Error('NotAllowedError')
    })
    const onrefused = vi.fn()
    const stop = offerTools(tools, { scope, onrefused })
    await settle()
    expect(onrefused).toHaveBeenCalledOnce()
    expect([...held.keys()]).toEqual(['change'])
    stop()
    manager.registerTool.mockRejectedValue(new Error('NotAllowedError'))
    const again = vi.fn()
    offerTools(tools, { scope, onrefused: again })
    await settle()
    expect(again).toHaveBeenCalledOnce()
  })
  test('one refused because it was stopped first isn’t reported', async () => {
    const { [shape]: scope } = browsers()
    const manager = 'toolManager' in scope ? scope.toolManager : scope.document.modelContext
    manager.registerTool.mockImplementation(async () => {
      await settle()
      throw new Error('AbortError')
    })
    const onrefused = vi.fn()
    offerTools(tools, { scope, onrefused })()
    await settle()
    await settle()
    expect(onrefused).not.toHaveBeenCalled()
  })
})

test('the draft gets its description, schemas and hints together', async () => {
  const { held, draft } = browsers()
  offerTools(tools, { scope: draft })
  await settle()
  expect(held.get('look')).toMatchObject({
    naturalLanguageProperties: {
      title: 'Look',
      description: 'Looks.',
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      annotations: { effectHint: 'none', outputTrustHint: 'untrusted' },
    },
  })
  expect(held.get('change').naturalLanguageProperties.annotations).toEqual({
    effectHint: 'modifies',
    outputTrustHint: 'trusted',
  })
})

test('Chrome gets them on the tool, with its own hints', async () => {
  const { held, chrome } = browsers()
  offerTools(tools, { scope: chrome })
  await settle()
  expect(held.get('look')).toMatchObject({
    title: 'Look',
    description: 'Looks.',
    inputSchema: { type: 'object' },
    outputSchema: { type: 'object' },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
  })
  expect(held.get('change').annotations).toEqual({ readOnlyHint: false, untrustedContentHint: false })
})
