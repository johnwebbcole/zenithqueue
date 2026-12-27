<script>
  import { untrack } from 'svelte'
  import { MIN_ALT_DEG, opticsOf, rigFields, validateRig } from '../core/gear.js'

  /** @typedef {import('../core/gear.js').RigFields} RigFields */

  /**
   * One scope and its camera, typed in. The frame and image scale follow as you type.
   * @type {{
   *   rig: import('../core/gear.js').Rig | null,
   *   title: string,
   *   onsave: (spec: import('../core/gear.js').RigSpec) => void,
   *   oncancel: () => void,
   * }}
   *
   * `rig` fills the form, and is null for an empty one.
   */
  const { rig, title, onsave, oncancel } = $props()

  const uid = $props.id()
  let fields = $state(untrack(() => rigFields(rig)))
  /** @type {import('../core/gear.js').RigErrors} */
  let errors = $state({})
  const optics = $derived(opticsOf(fields))

  /** @type {{ key: keyof RigFields, label: string, hint?: string, text?: boolean }[]} */
  const scope = [
    { key: 'name', label: 'Name', text: true },
    { key: 'focalMm', label: 'Focal length, mm', hint: 'The scope’s own, or the final one with a multiplier of 1.' },
    { key: 'reducer', label: 'Reducer or Barlow', hint: 'What it multiplies the focal length by, such as 0.8. 1 is none.' },
  ]
  /** @type {typeof scope} */
  const rest = [
    { key: 'apertureMm', label: 'Aperture, mm' },
    { key: 'camera', label: 'Camera', text: true },
    { key: 'wPx', label: 'Sensor width, pixels', hint: 'The longer side, from the camera’s specifications.' },
    { key: 'hPx', label: 'Sensor height, pixels' },
    { key: 'pixelUm', label: 'Pixel size, µm' },
    { key: 'minAltDeg', label: 'Minimum altitude, degrees', hint: `From ${MIN_ALT_DEG}. Nothing lower is planned.` },
    { key: 'refocusEveryC', label: 'Refocus for each drop of, °C' },
    { key: 'refocusMin', label: 'Each refocus takes, minutes' },
  ]

  /** @param {SubmitEvent & { currentTarget: HTMLFormElement }} event */
  function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateRig(fields)
    errors = result.errors ?? {}
    if (result.rig) onsave(result.rig)
    // The first wrong field may be off the screen.
    else requestAnimationFrame(() => /** @type {HTMLElement | null} */ (form.querySelector('[aria-invalid]'))?.focus())
  }
</script>

{#snippet field(/** @type {(typeof scope)[number]} */ { key, label, hint, text })}
  <div class="field">
    <label for="{uid}-{key}">{label}</label>
    <input
      id="{uid}-{key}"
      inputmode={text ? 'text' : 'decimal'}
      autocomplete="off"
      bind:value={fields[key]}
      aria-invalid={errors[key] ? true : undefined}
      aria-describedby={[hint && `${uid}-${key}-hint`, errors[key] && `${uid}-${key}-error`].filter(Boolean).join(' ') ||
        undefined}
    />
    {#if hint}<small class="muted" id="{uid}-{key}-hint">{hint}</small>{/if}
    {#if errors[key]}<p class="error" id="{uid}-{key}-error" role="alert">{errors[key]}</p>{/if}
  </div>
{/snippet}

<form class="entry" aria-label={title} novalidate onsubmit={save}>
  <h3>{title}</h3>
  {#each scope as each (each.key)}
    {@render field(each)}
  {/each}
  {#each rest as each (each.key)}
    {@render field(each)}
  {/each}
  <p class="result" role="status">
    {#if optics}
      At {optics.focalMm} mm, the frame is <strong>{optics.frame.map(Math.round).join(' × ')} arcmin</strong>, at
      <strong>{optics.scale.toFixed(2)} arcsec/pixel</strong>.
    {:else}
      The frame and image scale show once the focal length and sensor are filled in.
    {/if}
  </p>
  <div class="actions">
    <button type="submit" class="button">Save</button>
    <button type="button" class="button" onclick={oncancel}>Cancel</button>
  </div>
</form>

<style>
  h3 {
    margin: 0;
  }
  /* In view while the numbers above it are typed. */
  .result {
    position: sticky;
    bottom: 0;
    margin: 0;
    padding: 8px 0;
    background: var(--bg);
  }
</style>
