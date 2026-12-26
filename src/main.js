import { mount } from 'svelte'
import App from './App.svelte'
import { loadDevDefaults } from './state.svelte.js'
import './style.css'

if (import.meta.env.DEV) await loadDevDefaults()
const target = document.getElementById('app')
if (!target) throw new Error('The page has no #app element')
mount(App, { target })
