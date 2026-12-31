<script>
  import { CREDITS, PACK_DOWNLOAD } from '../data/credits.js'

  /** @typedef {import('../data/credits.js').Credit['group']} Group */

  /** @type {{ id: Group, title: string }[]} */
  const groups = [
    { id: 'pictures', title: 'Preview pictures' },
    { id: 'targets', title: 'Target list' },
    { id: 'stars', title: 'Bright stars' },
    { id: 'compass', title: 'Compass correction' },
    { id: 'forecast', title: 'Cloud, haze, temperature and seeing forecast' },
    { id: 'software', title: 'Software' },
  ]

  // The links here sit at the bottom of long pages, and the address change alone doesn't scroll.
  $effect(() => scrollTo(0, 0))
</script>

<p>ZenithQueue is free, with no purchases or ads. Some of the licenses below allow only that kind of use.</p>
<p>
  ZenithQueue works with the ASIAIR app and reads Observer Pro horizon files. Neither ZWO nor the maker of Observer Pro
  made or endorses it. Nor does anyone credited below.
</p>

{#each groups as group (group.id)}
  <section>
    <h2>{group.title}</h2>
    {#if group.id === 'pictures'}
      <p>Each preview picture is shared under its source’s license, not the app’s.</p>
      {#if PACK_DOWNLOAD}
        <p><a href={PACK_DOWNLOAD} rel="noreferrer">Download the preview pack</a></p>
      {:else}
        <p>The preview pack is not yet offered as a separate download.</p>
      {/if}
    {:else if group.id === 'targets'}
      <p>
        The target list is adapted from these sources and shared under
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer">CC BY-SA 4.0</a>.
      </p>
    {/if}
    {#each CREDITS.filter((c) => c.group === group.id) as source (source.id)}
      <h3>{source.name}</h3>
      <p>{source.gives}</p>
      {#each source.credit as line (line)}
        <p>{line}</p>
      {/each}
      <p class="muted">
        Source:
        {#each source.links as { label, url }, i (url)}{i ? ', ' : ''}<a href={url} rel="noreferrer">{label}</a>{/each}.
        License:
        {#each source.licenses as { label, url }, i (url)}{i ? ', ' : ''}<a href={url} rel="noreferrer">{label}</a
          >{/each}.
        {#if source.note}{source.note}{/if}
        Read {source.checked}.
      </p>
      {#if source.notice}
        <details>
          <summary>License text</summary>
          <p class="notice">{source.notice}</p>
        </details>
      {/if}
    {/each}
  </section>
{/each}

<style>
  h3 {
    font-size: 1rem;
    margin: 24px 0 4px;
  }
  p,
  h3 {
    overflow-wrap: anywhere;
  }
  h3 + p,
  p + p {
    margin-top: 4px;
  }
  summary {
    cursor: pointer;
    padding: 8px 0;
  }
  .notice {
    white-space: pre-line;
    font-size: 0.85rem;
  }
</style>
