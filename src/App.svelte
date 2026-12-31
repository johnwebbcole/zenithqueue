<script>
  import { agent, dismissChanges, undoChange } from './agent.svelte.js'
  import { exportSettings } from './backup.svelte.js'
  import AgentNotice from './components/AgentNotice.svelte'
  import BackupNotice from './components/BackupNotice.svelte'
  import UpdateNotice from './components/UpdateNotice.svelte'
  import CreditsScreen from './screens/CreditsScreen.svelte'
  import HorizonGearScreen from './screens/HorizonGearScreen.svelte'
  import NextUpScreen from './screens/NextUpScreen.svelte'
  import TargetDetailScreen from './screens/TargetDetailScreen.svelte'
  import TargetsScreen from './screens/TargetsScreen.svelte'
  import TonightScreen from './screens/TonightScreen.svelte'
  import { hasSettings, isBackedUp } from './core/backup.js'
  import { hashFor, parseHash, readView } from './core/route.js'
  import { versionLabel, versionSpoken } from './core/version.js'
  import { offline, reloadToUpdate } from './offline.svelte.js'
  import { backup, clock, rigIds, settings, show, viewToWrite } from './state.svelte.js'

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

  const CLOCK_MS = 60_000

  /** Show the night and scope the address names, if it names any. */
  function readAddress(/** @type {ReturnType<typeof parseHash>} */ address) {
    const view = readView(address.query, rigIds())
    if (view) show(view)
  }

  const opened = parseHash(location.hash)
  readAddress(opened)
  let route = $state(opened)
  /** The screen the target on show was opened from. Kept with its history entry, so a reload has it. */
  let from = $state(history.state?.from ?? '')

  function followAddress() {
    const next = parseHash(location.hash)
    // An entry seen before has its state. Back and Forward to it keep the night being looked at, so
    // only a new address is read.
    if (history.state) from = history.state.from
    else {
      readAddress(next)
      from = next.screen === 'targets' && next.id && !route.id ? route.screen || 'tonight' : ''
    }
    route = next
  }

  const tick = () => (clock.now = new Date())
  $effect(() => {
    const timer = setInterval(tick, CLOCK_MS)
    return () => clearInterval(timer)
  })

  const current = $derived(
    [...screens, creditsPage].find((s) => s.id === route.screen) ?? /** @type {Screen} */ (screens[0]),
  )
  /** The target shown on its own page, or '' for none. */
  const targetId = $derived(route.screen === 'targets' ? route.id : '')

  /** The address of a screen or a target, for the night and scope being looked at. */
  const linkTo = (/** @type {string} */ screen, id = '') => hashFor({ screen, id }, viewToWrite())
  const back = $derived.by(() => {
    const screen = screens.find((s) => s.id === from) ?? /** @type {Screen} */ (screens[1])
    return { href: linkTo(screen.id), label: screen.label }
  })

  // The address follows what is on show. Replacing it keeps Back from filling up with dates, and
  // fires no hashchange, so it is never read back.
  $effect(() => {
    const hash = linkTo(current.id, targetId)
    // The bare address of the app stays bare until there is something to say.
    const url = route.screen || hash.includes('?') ? hash : location.href
    try {
      history.replaceState({ from }, '', url)
    } catch {
      // Safari refuses after very many changes in a few seconds. The next one puts it right.
    }
  })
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

<!-- A phone that slept may not have run the timer. -->
<svelte:window onhashchange={followAddress} onfocus={tick} onpageshow={tick} />
<svelte:document onvisibilitychange={tick} />

<header class="bar">
  <div class="title">
    <span class="brand">ZenithQueue</span>
    <!-- Which build this is, to tell after an update whether this copy is still the old one. -->
    <span class="version">
      <span aria-hidden="true">{versionLabel(__APP_VERSION__, __APP_COMMIT__)}</span>
      <span class="spoken">{versionSpoken(__APP_VERSION__, __APP_COMMIT__)}</span>
    </span>
  </div>
  <nav aria-label="Screens">
    {#each screens as screen (screen.id)}
      <a href={linkTo(screen.id)} aria-current={screen.id === current?.id ? 'page' : undefined}>{screen.label}</a>
    {/each}
  </nav>
</header>
{#if current}
  <main>
    <!-- On every screen, Next up too, since it is about something the person didn't do. -->
    <AgentNotice changes={agent.changes} onundo={undoChange} ondismiss={dismissChanges} />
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
      <TargetDetailScreen id={targetId} {back} />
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
