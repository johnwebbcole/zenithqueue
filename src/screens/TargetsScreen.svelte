<script>
  import NeedsSetup from '../components/NeedsSetup.svelte'
  import TargetList from '../components/TargetList.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { RIGS } from '../data/gear.js'
  import { maskInUse } from '../core/settings.js'
  import { plan, settings } from '../state.svelte.js'

  const mask = $derived(maskInUse(settings))
  const rig = $derived(RIGS.find((r) => r.id === plan.rigId))
  const date = $derived(plan.date ?? (settings.site ? tonightAt(new Date(), settings.site) : ''))
</script>

{#if settings.site && mask && rig}
  <div class="choices">
    <fieldset>
      <legend>Scope</legend>
      {#each RIGS as { id, name } (id)}
        <label><input type="radio" name="scope" value={id} bind:group={plan.rigId} />{name}</label>
      {/each}
    </fieldset>
    <label class="date">Evening of <input type="date" bind:value={() => date, (value) => (plan.date = value)} /></label>
  </div>
  <TargetList site={settings.site} trees={mask.points} {rig} {date} />
{:else}
  <NeedsSetup hasSite={!!settings.site} hasTrees={!!mask} to="list targets" />
{/if}

<style>
  .choices {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px 24px;
  }
  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
  }
  fieldset label {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 14px;
    border: 1px solid var(--line);
    border-radius: 6px;
    cursor: pointer;
  }
  fieldset label:has(:checked) {
    border-color: var(--accent);
  }
  input[type='radio'] {
    margin: 0;
    accent-color: var(--accent);
  }
  .date {
    display: grid;
  }
  input[type='date'] {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 9px 12px;
  }
</style>
