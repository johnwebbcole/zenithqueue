<script>
  import { exportSettings } from '../backup.svelte.js'
  import BackupSection from '../components/BackupSection.svelte'
  import HorizonChart from '../components/HorizonChart.svelte'
  import SiteForm from '../components/SiteForm.svelte'
  import { hasSettings } from '../core/backup.js'
  import { frameArcmin, pixelScale } from '../core/gear.js'
  import { horizonFromMask, parseHzn } from '../core/horizon.js'
  import { FILTERS, RIGS } from '../data/gear.js'
  import { backup, restoreSettings, settings } from '../state.svelte.js'

  let error = $state('')

  const highest = $derived(
    settings.horizon?.points.reduce((a, b) => (b.alt > a.alt ? b : a), { az: 0, alt: 0 }),
  )

  /** @type {Record<import('../core/gear.js').Band, string>} */
  const bandNames = { broadband: 'Broadband', ha: 'Ha', hb: 'Hb', oiii: 'OIII', sii: 'SII' }

  /**
   * @param {File} file
   * @returns {Promise<ImageData>}
   */
  async function readPixels(file) {
    const bitmap = await createImageBitmap(file)
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
    if (!context) throw new Error('This browser can’t read the image')
    context.drawImage(bitmap, 0, 0)
    return context.getImageData(0, 0, bitmap.width, bitmap.height)
  }

  /**
   * @param {Event} event
   * @returns {Promise<void>}
   */
  async function importMask(event) {
    const input = /** @type {HTMLInputElement} */ (event.target)
    const file = input.files?.[0]
    if (!file) return
    error = ''
    try {
      const isImage = file.name.toLowerCase().endsWith('.png')
      const points = isImage ? horizonFromMask(await readPixels(file)) : parseHzn(await file.text())
      settings.horizon = { name: file.name.replace(/\.[^.]+$/, ''), points }
    } catch (cause) {
      error = `Couldn’t import ${file.name}. ${cause instanceof Error ? cause.message : ''}`
    }
    input.value = ''
  }
</script>

<section>
  <h2>Site</h2>
  <SiteForm site={settings.site} onsave={(site) => (settings.site = site)} />
</section>

<section>
  <h2>{settings.horizon?.name ?? 'Tree line'}</h2>
  {#if settings.horizon}
    <HorizonChart points={settings.horizon.points} />
    {#if highest}
      <p class="muted">Highest trees: {Math.round(highest.alt)}° at {Math.round(highest.az)}°</p>
    {/if}
  {:else}
    <p>Import the .hzn file or PNG mask you shared from Observer Pro.</p>
  {/if}
  <label class="button">
    {settings.horizon ? 'Replace mask' : 'Import mask'}
    <input type="file" accept=".hzn,.png,.txt" onchange={importMask} />
  </label>
  {#if error}<p role="alert" class="error">{error}</p>{/if}
</section>

<section>
  <h2>Scopes</h2>
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th>Scope</th>
          <th>Focal length</th>
          <th>Frame</th>
          <th>Image scale</th>
        </tr>
      </thead>
      <tbody>
        {#each RIGS as rig (rig.id)}
          <tr>
            <td>{rig.name}</td>
            <td>{rig.focalMm} mm</td>
            <td>{frameArcmin(rig).map(Math.round).join(' × ')} arcmin</td>
            <td>{pixelScale(rig).toFixed(2)} arcsec/pixel</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<section>
  <h2>Filter wheel</h2>
  <ol>
    {#each FILTERS as filter (filter.id)}
      <li>
        {filter.name}
        <span class="muted">{filter.passes.map((b) => bandNames[b]).join(' + ') || 'blocks all light'}</span>
      </li>
    {/each}
  </ol>
</section>

<BackupSection
  canExport={hasSettings(settings)}
  exported={backup.record?.exported ?? null}
  onexport={exportSettings}
  onrestore={restoreSettings}
/>
