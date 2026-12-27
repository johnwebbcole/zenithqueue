<script>
  import { exportSettings } from './backup.svelte.js'
  import BackupNotice from './components/BackupNotice.svelte'
  import UpdateNotice from './components/UpdateNotice.svelte'
  import CreditsScreen from './screens/CreditsScreen.svelte'
  import HorizonGearScreen from './screens/HorizonGearScreen.svelte'
  import NextUpScreen from './screens/NextUpScreen.svelte'
  import TargetDetailScreen from './screens/TargetDetailScreen.svelte'
  import TargetsScreen from './screens/TargetsScreen.svelte'
  import TonightScreen from './screens/TonightScreen.svelte'
  import { hasSettings, isBackedUp } from './core/backup.js'
  import { parseHash } from './core/route.js'
  import { offline, reloadToUpdate } from './offline.svelte.js'
  import { backup, settings } from './state.svelte.js'

  /** @typedef {{ id: string, label: string, title: string }} Screen */

  /** @type {Screen[]} */
  const screens = [
    { id: 'tonight', label: 'Tonight', title: 'Tonight' },
    { id: 'targets', label: 'Targets', title: 'Targets' },
    { id: 'next', label: 'Next up', title: 'Next up' },
    { id: 'setup', label: 'Horizon', title: 'Horizon and gear' },
  ]

  /** Reached by links, not a tab (D-11 keeps five screens). @type {Screen} */
  const creditsPage = { id: 'credits', label: 'Credits', title: 'Credits' }

  let route = $state(parseHash(location.hash))
  const current = $derived([...screens, creditsPage].find((s) => s.id === route.screen) ?? screens[0])
  /** The target shown on its own page, or '' for none. */
  const targetId = $derived(route.screen === 'targets' ? route.id : '')
  /** Next up is read at the scope, so nothing else competes for attention there. */
  const quiet = $derived(current?.id === 'next')
  // Next up is all red on black, the header and tabs too, to spare night vision. index.html does
  // the same before the app loads.
  $effect.pre(() => {
    document.documentElement.toggleAttribute('data-red', quiet)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', quiet ? '#000000' : '#0b0d12')
  })
  const remind = $derived(!quiet && hasSettings(settings) && !isBackedUp(backup.record, settings))
</script>

<svelte:window onhashchange={() => (route = parseHash(location.hash))} />

<header class="bar">
  <span class="brand">ZenithQueue</span>
  <nav aria-label="Screens">
    {#each screens as screen (screen.id)}
      <a href="#{screen.id}" aria-current={screen.id === current?.id ? 'page' : undefined}>{screen.label}</a>
    {/each}
  </nav>
</header>
{#if current}
  <main>
    {#if offline.update && !quiet}
      <UpdateNotice onreload={reloadToUpdate} />
    {/if}
    {#if remind}
      <BackupNotice onexport={exportSettings} />
    {/if}
    {#if !targetId}
      <h1>{current.title}</h1>
    {/if}
    {#if targetId}
      <TargetDetailScreen id={targetId} />
    {:else if current.id === 'setup'}
      <HorizonGearScreen />
    {:else if current.id === 'targets'}
      <TargetsScreen />
    {:else if current.id === 'credits'}
      <CreditsScreen />
    {:else if current.id === 'tonight'}
      <TonightScreen />
    {:else}
      <NextUpScreen />
    {/if}
  </main>
{/if}
