<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import HorizonGearScreen from './screens/HorizonGearScreen.vue'
import PlaceholderScreen from './screens/PlaceholderScreen.vue'

/** @typedef {{ id: string, label: string, title: string, coming: string }} Screen */

/** @type {Screen[]} */
const screens = [
  {
    id: 'tonight',
    label: 'Tonight',
    title: 'Tonight',
    coming: 'The night’s plan for each scope, side by side.',
  },
  {
    id: 'targets',
    label: 'Targets',
    title: 'Targets',
    coming: 'Everything that clears your trees tonight, ranked for each scope.',
  },
  {
    id: 'next',
    label: 'Next up',
    title: 'Next up',
    coming: 'Time left on this target, and the three best replacements.',
  },
  { id: 'setup', label: 'Horizon', title: 'Horizon and gear', coming: '' },
]

const readHash = () => location.hash.slice(1)
const hash = ref(readHash())
const current = computed(() => screens.find((s) => s.id === hash.value) ?? screens[0])
const onHash = () => void (hash.value = readHash())
onMounted(() => addEventListener('hashchange', onHash))
onUnmounted(() => removeEventListener('hashchange', onHash))
</script>

<template>
  <header class="bar">
    <span class="brand">ZenithQueue</span>
    <nav aria-label="Screens">
      <a
        v-for="screen in screens"
        :key="screen.id"
        :href="`#${screen.id}`"
        :aria-current="screen.id === current?.id ? 'page' : undefined"
        >{{ screen.label }}</a
      >
    </nav>
  </header>
  <main v-if="current">
    <h1>{{ current.title }}</h1>
    <HorizonGearScreen v-if="current.id === 'setup'" />
    <PlaceholderScreen v-else :coming="current.coming" />
  </main>
</template>
