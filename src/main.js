// First, so that it hears an error in any of the others.
import './reportErrors.js'
import './countVisit.js'
import { mount } from 'svelte'
import { startAgents } from './agent.svelte.js'
import App from './App.svelte'
import { startOffline } from './offline.svelte.js'
import { loadPreviews } from './previews.svelte.js'
import { loadDevDefaults } from './state.svelte.js'
import './style.css'

if (import.meta.env.DEV) await loadDevDefaults()
const target = document.getElementById('app')
if (!target) throw new Error('The page has no #app element')
mount(App, { target })
startAgents()
// Not awaited: the app works without the pictures, and takes them when they are read.
loadPreviews()
// Not in development, where saved files would hide changes.
if (import.meta.env.PROD) startOffline()
