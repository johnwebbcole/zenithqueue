<script>
  import { frameArcmin, pixelScale } from '../core/gear.js'
  import RigForm from './RigForm.svelte'

  /** @typedef {import('../core/gear.js').Rig} Rig */

  /**
   * The scopes, to add, change, copy and remove.
   * @type {{
   *   rigs: Rig[],
   *   uses: (id: string) => string[],
   *   onsave: (spec: import('../core/gear.js').RigSpec, id: string | null) => void,
   *   onremove: (id: string) => void,
   * }}
   *
   * `uses` says what a scope is used by, before it is removed. A null id adds a scope.
   */
  const { rigs, uses, onsave, onremove } = $props()

  /** The one thing open. @type {{ id: string | null, action: 'edit' | 'copy' | 'add' | 'remove' } | null} */
  let open = $state(null)

  /**
   * @param {import('../core/gear.js').RigSpec} spec
   * @param {string | null} id
   */
  function save(spec, id) {
    onsave(spec, id)
    open = null
  }

  /** @param {string} id */
  function remove(id) {
    onremove(id)
    open = null
  }

  const focalRatio = (/** @type {Rig} */ rig) => Math.round((10 * rig.focalMm) / rig.apertureMm) / 10
</script>

<ul class="gear">
  {#each rigs as rig (rig.id)}
    <li>
      {#if open?.id === rig.id && open.action === 'edit'}
        <RigForm {rig} title="Edit {rig.name}" onsave={(spec) => save(spec, rig.id)} oncancel={() => (open = null)} />
      {:else if open?.id === rig.id && open.action === 'copy'}
        <RigForm
          rig={{ ...rig, name: `${rig.name} copy` }}
          title="Copy of {rig.name}"
          onsave={(spec) => save(spec, null)}
          oncancel={() => (open = null)}
        />
      {:else}
        <p><strong>{rig.name}</strong></p>
        <p>
          {rig.focalMm} mm, f/{focalRatio(rig)}. Frame {frameArcmin(rig).map(Math.round).join(' × ')} arcmin, at
          {pixelScale(rig).toFixed(2)} arcsec/pixel.
        </p>
        <p class="muted">{rig.sensor.name}. Minimum altitude {rig.minAltDeg}°.</p>
        {#if open?.id === rig.id}
          <div class="ask" role="group" aria-label="Remove {rig.name}?">
            <p>Remove <strong>{rig.name}</strong>?</p>
            {#each uses(rig.id) as use (use)}
              <p>{use}</p>
            {/each}
            <div class="actions">
              <button type="button" class="button" onclick={() => remove(rig.id)}>Remove</button>
              <button type="button" class="button" onclick={() => (open = null)}>Cancel</button>
            </div>
          </div>
        {:else}
          <div class="actions">
            <button type="button" class="button" aria-label="Edit {rig.name}" onclick={() => (open = { id: rig.id, action: 'edit' })}>
              Edit
            </button>
            <button type="button" class="button" aria-label="Copy {rig.name}" onclick={() => (open = { id: rig.id, action: 'copy' })}>
              Copy
            </button>
            <button
              type="button"
              class="button"
              aria-label="Remove {rig.name}"
              disabled={rigs.length === 1}
              onclick={() => (open = { id: rig.id, action: 'remove' })}
            >
              Remove
            </button>
          </div>
        {/if}
      {/if}
    </li>
  {/each}
</ul>
{#if !rigs.length}<p>No scope is set up. Add yours, or load gear from a file or the example, under Filter wheel.</p>{/if}
{#if rigs.length === 1}<p class="muted">The last scope can’t be removed.</p>{/if}

{#if open?.action === 'add'}
  <RigForm rig={null} title="New scope" onsave={(spec) => save(spec, null)} oncancel={() => (open = null)} />
{:else}
  <button type="button" class="button" onclick={() => (open = { id: null, action: 'add' })}>Add a scope</button>
{/if}
