<script setup>
import { computed } from 'vue'
import { treeAltitude } from '../core/horizon.js'

const props = defineProps({
  points: {
    /** @type {import('vue').PropType<import('../core/horizon.js').HorizonPoint[]>} */
    type: Array,
    required: true,
  },
})

const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']
const trees = computed(() => {
  const line = Array.from({ length: 361 }, (_, az) => `${az * 2},${180 - treeAltitude(props.points, az) * 2}`)
  return `0,180 ${line.join(' ')} 720,180`
})
</script>

<template>
  <svg viewBox="-34 -8 770 214" role="img" aria-label="Height of the trees in each compass direction">
    <g v-for="alt in [0, 30, 60, 90]" :key="alt">
      <line x1="0" x2="720" :y1="180 - alt * 2" :y2="180 - alt * 2" class="grid" />
      <text x="-6" :y="184 - alt * 2" text-anchor="end">{{ alt }}°</text>
    </g>
    <polygon :points="trees" class="trees" />
    <text v-for="(name, i) in compass" :key="i" :x="i * 90" y="200" text-anchor="middle">{{ name }}</text>
  </svg>
</template>
