<script setup>
import { computed, ref } from 'vue'
import HorizonChart from '../components/HorizonChart.vue'
import { frameArcmin, pixelScale } from '../core/gear.js'
import { horizonFromMask, parseHzn } from '../core/horizon.js'
import { FILTERS, RIGS } from '../data/gear.js'
import { settings } from '../state.js'

const error = ref('')

const highest = computed(() =>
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
  error.value = ''
  try {
    const isImage = file.name.toLowerCase().endsWith('.png')
    const points = isImage ? horizonFromMask(await readPixels(file)) : parseHzn(await file.text())
    settings.horizon = { name: file.name.replace(/\.[^.]+$/, ''), points }
  } catch (cause) {
    error.value = `Couldn’t import ${file.name}. ${cause instanceof Error ? cause.message : ''}`
  }
  input.value = ''
}
</script>

<template>
  <section>
    <h2>{{ settings.horizon?.name ?? 'Tree line' }}</h2>
    <template v-if="settings.horizon">
      <HorizonChart :points="settings.horizon.points" />
      <p v-if="highest" class="muted">
        Highest trees: {{ Math.round(highest.alt) }}° at {{ Math.round(highest.az) }}°
      </p>
    </template>
    <p v-else>Import the .hzn file or PNG mask you shared from Observer Pro.</p>
    <label class="button">
      {{ settings.horizon ? 'Replace mask' : 'Import mask' }}
      <input type="file" accept=".hzn,.png,.txt" @change="importMask" />
    </label>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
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
          <tr v-for="rig in RIGS" :key="rig.id">
            <td>{{ rig.name }}</td>
            <td>{{ rig.focalMm }} mm</td>
            <td>{{ frameArcmin(rig).map(Math.round).join(' × ') }} arcmin</td>
            <td>{{ pixelScale(rig).toFixed(2) }} arcsec/pixel</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section>
    <h2>Filter wheel</h2>
    <ol>
      <li v-for="filter in FILTERS" :key="filter.id">
        {{ filter.name }} <span class="muted">{{ filter.passes.map((b) => bandNames[b]).join(' + ') }}</span>
      </li>
    </ol>
  </section>
</template>
