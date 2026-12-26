<script>
  import { untrack } from 'svelte'
  import TargetList from '../components/TargetList.svelte'
  import { tonightAt } from '../core/tonight.js'
  import { RIGS } from '../data/gear.js'
  import { settings } from '../state.svelte.js'

  let rigId = $state(RIGS[0]?.id)
  const rig = $derived(RIGS.find((r) => r.id === rigId))
  let date = $state(untrack(() => (settings.site ? tonightAt(new Date(), settings.site) : '')))

  const missing = $derived(
    [!settings.site && 'your site', !settings.horizon && 'your tree line'].filter(Boolean).join(' and '),
  )
</script>

{#if settings.site && settings.horizon && rig}
  <div class="choices">
    <fieldset>
      <legend>Scope</legend>
      {#each RIGS as { id, name } (id)}
        <label><input type="radio" name="scope" value={id} bind:group={rigId} />{name}</label>
      {/each}
    </fieldset>
    <label class="date">Evening of <input type="date" bind:value={date} /></label>
  </div>
  <TargetList site={settings.site} trees={settings.horizon.points} {rig} {date} />
{:else}
  <p>To list targets, ZenithQueue needs {missing}.</p>
  <p><a href="#setup">Set up under Horizon and gear</a></p>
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
