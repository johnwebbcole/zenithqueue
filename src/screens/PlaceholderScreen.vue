<script setup>
import { settings } from '../state.js'

defineProps({ coming: { type: String, required: true } })
</script>

<template>
  <p>{{ coming }}</p>
  <p class="muted">Not built yet.</p>
  <p v-if="!settings.horizon"><a href="#setup">Import your horizon mask</a> to get ready.</p>
</template>
