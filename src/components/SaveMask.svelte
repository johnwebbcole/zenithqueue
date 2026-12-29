<script>
  import { hznFileName, toHzn } from '../core/horizon.js'
  import { saveFile } from '../platform/saveFile.js'

  /**
   * Save a tree line as a horizon file. This is not a backup, so it records none.
   * @type {{ name: string, points: import('../core/horizon.js').HorizonPoint[], children?: import('svelte').Snippet }}
   */
  let { name, points, children } = $props()

  let saved = $state('')

  async function save() {
    const file = new File([toHzn(points)], hznFileName(name), { type: 'text/plain' })
    if (await saveFile(file)) saved = `Saved ${file.name}`
  }
</script>

<div class="actions">
  {@render children?.()}
  <button type="button" class="button" aria-label="Save as a file: {name}" onclick={save}>Save as a file</button>
</div>
<p role="status">{saved}</p>
