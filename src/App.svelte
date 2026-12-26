<script>
  import HorizonGearScreen from './screens/HorizonGearScreen.svelte'
  import PlaceholderScreen from './screens/PlaceholderScreen.svelte'
  import TargetsScreen from './screens/TargetsScreen.svelte'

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
      coming: '',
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
  let hash = $state(readHash())
  const current = $derived(screens.find((s) => s.id === hash) ?? screens[0])
</script>

<svelte:window onhashchange={() => (hash = readHash())} />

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
    <h1>{current.title}</h1>
    {#if current.id === 'setup'}
      <HorizonGearScreen />
    {:else if current.id === 'targets'}
      <TargetsScreen />
    {:else}
      <PlaceholderScreen coming={current.coming} />
    {/if}
  </main>
{/if}
