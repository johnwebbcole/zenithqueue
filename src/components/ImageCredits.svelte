<script>
  /**
   * The credit owed for every picture on the screen (D-35).
   * @type {{ credits: import('../core/pack.js').Credit[] }}
   */
  const { credits } = $props()
</script>

{#if credits.length}
  <section>
    <h2>Picture credits</h2>
    <ul class="muted">
      {#each credits as credit (credit.credit + credit.license)}
        <li>
          {#if credit.url}<a href={credit.url} rel="noreferrer">{credit.name}</a>{:else}{credit.name}{/if}.
          {credit.credit}
          License:
          {#if credit.licenseUrl}
            <a href={credit.licenseUrl} rel="noreferrer">{credit.license}</a>.
          {:else}
            {credit.license}.
          {/if}
        </li>
      {/each}
    </ul>
    <p><a href="#credits">All credits</a></p>
  </section>
{/if}

<style>
  ul {
    padding-left: 20px;
    font-size: 0.85rem;
    overflow-wrap: anywhere;
  }
  li {
    margin-bottom: 8px;
  }
</style>
