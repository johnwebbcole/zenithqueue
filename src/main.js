import { createApp } from 'vue'
import App from './App.vue'
import { loadDevDefaults } from './state.js'
import './style.css'

if (import.meta.env.DEV) await loadDevDefaults()
createApp(App).mount('#app')
