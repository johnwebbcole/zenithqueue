<script>
  import { toAsiairPlan, toCoordinates } from '../core/asiair.js'
  import { cameraAngle } from '../core/framing.js'
  import { frameArcmin, wheelOf } from '../core/gear.js'
  import { GUESSES } from '../core/overhead.js'
  import { bestFilter } from '../core/score.js'
  import { goalRows, shotList, shotListText, stretchRows, targetRows, totalRow } from '../core/shotList.js'
  import { MIN_WINDOW_MINUTES, eveningName } from '../core/tonight.js'
  import CopyButton from './CopyButton.svelte'
  import ExposureFields from './ExposureFields.svelte'
  import ShootNights from './ShootNights.svelte'
  import ShotRows from './ShotRows.svelte'

  /**
   * Everything to set at the scope to shoot this target on one night or several, to read, type or paste (D-11).
   * @type {{
   *   target: import('../core/target.js').Target,
   *   nights: import('../core/shotList.js').ClearNight[],
   *   several?: boolean,
   *   rig: import('../core/gear.js').Rig,
   *   filters: import('../core/gear.js').Filter[],
   *   tz: string,
   *   subSec?: number,
   *   allowances?: import('../core/overhead.js').Allowances,
   *   angle?: number,
   *   progress?: import('../core/score.js').Progress,
   *   onfilter?: (filterId: string) => void,
   *   onsubsec?: (subSec: number) => void,
   *   ondrop?: (dropC: number | undefined, date: string) => void,
   *   forecast?: import('svelte').Snippet,
   * }}
   *
   * `several` is for a run of nights, of which `nights` are those ticked. `angle` is the camera angle saved
   * for this target and scope. `forecast` is the choice to use one, shown beside a single night's drop.
   */
  const {
    target,
    nights,
    several = false,
    rig,
    filters,
    tz,
    subSec = 300,
    allowances = GUESSES,
    angle,
    progress,
    onfilter = () => {},
    onsubsec = () => {},
    ondrop = () => {},
    forecast,
  } = $props()

  const uid = $props.id()
  // A filter that passes nothing is a cover, not a choice.
  const wheel = $derived(wheelOf(rig, filters).filter(({ passes }) => passes.length))
  const best = $derived(bestFilter(target, wheel))

  const list = $derived(shotList(nights, { subSec, rig, allowances }))
  /** Why there is nothing to shoot on any night, going by one that at least gets dark if there is one. */
  const why = $derived(list.frames ? null : ((list.nights.find((shot) => shot.why !== 'dark') ?? list.nights[0])?.why ?? null))
  const [night] = $derived(nights)
  /** The same every night, as the best filter depends only on the target and the wheel. */
  const filter = $derived(nights.find((one) => one.filter)?.filter)
  const stretches = $derived(list.nights.flatMap((shot) => shot.stretches))
  const about = $derived(targetRows(target, { rig, angle }))
  const angled = $derived(cameraAngle(target, frameArcmin(rig), angle) !== null)
  const sums = $derived([...(stretches.length > 1 ? [totalRow(list)] : []), ...goalRows(list, progress)])
  /** A line for each stretch, since the ASIAIR moves on when a line's frames are done. */
  const planText = $derived(toAsiairPlan(stretches.map(() => ({ targetId: target.id })), [target]))
  const listText = $derived(shotListText(target, list, { rig, tz, angle, progress }))

  /** Go to a heading further down. A link would change the address, which names the screen. */
  function goTo(/** @type {string} */ id) {
    const heading = document.getElementById(id)
    heading?.scrollIntoView()
    heading?.focus({ preventScroll: true })
  }
</script>

{#snippet extras(/** @type {string} */ label)}
  {#if label === 'Camera angle' && !angled}
    <button type="button" class="jump" onclick={() => goTo('framing')}>Set it in Framing</button>
  {:else if label === 'Dec'}
    <div class="copy"><CopyButton text={toCoordinates(target)} label="Copy coordinates" /></div>
  {/if}
{/snippet}

<section aria-labelledby="{uid}-title">
  <h2 id="{uid}-title">Shoot this</h2>
  {#if several}
    {#if nights.length}
      <ShootNights {target} {list} text={listText} {nights} {rig} {tz} {progress} {ondrop} />
      {#if why === 'filter'}
        <p>Choose a filter below to see the times anyway.</p>
      {:else if why}
        <p><button type="button" class="jump" onclick={() => goTo('best-months')}>See its best months</button></p>
      {/if}
    {:else}
      <p>No night is ticked, so there is nothing to shoot. Tick the ones you expect to be clear.</p>
    {/if}
  {:else if why}
    <p>
      {#if why === 'dark'}
        It never gets fully dark that night, so there is nothing to shoot.
      {:else if why === 'filter'}
        No filter in the wheel suits it, so there are no times to give. Choose one below to see them anyway.
      {:else}
        It isn’t clear for {MIN_WINDOW_MINUTES} minutes in one stretch that night, so there is nothing to shoot.
        {#if night?.moonMinutes}
          The moon takes some of its time, so try another filter below, or a night when the moon is less full.
        {/if}
      {/if}
      {#if why !== 'filter'}
        <button type="button" class="jump" onclick={() => goTo('best-months')}>See its best months</button>
      {/if}
    </p>
  {:else}
    <p class="muted">Evening of {eveningName(night?.date ?? '')} with the {rig.name}, in the site’s time.</p>
    <div class="buttons">
      <div><CopyButton text={planText} label="Copy for the ASIAIR" /></div>
      <div><CopyButton text={listText} label="Copy shot list" /></div>
    </div>
    <p class="muted">
      The ASIAIR takes only the name and position from a paste{stretches.length > 1 ? ', a line for each stretch' : ''}.
      Set the rest from here.
    </p>
    {#each stretches as stretch, i (+stretch.start)}
      {#if stretches.length > 1}<h3>Stretch {i + 1} of {stretches.length}</h3>{/if}
      <ShotRows rows={stretchRows(stretch, { tz, minAltDeg: rig.minAltDeg })} />
    {/each}
    {#if stretches.length > 1}
      <p class="muted">
        The ASIAIR goes straight on when a line’s frames are done. If it lets you delay a line, delay the next by the
        wait given. If not, make each stretch a plan of its own.
      </p>
    {/if}
    {#if sums.length}<ShotRows rows={sums} />{/if}
  {/if}

  {#if several || stretches.length > 1 || why}<h3>The target</h3>{/if}
  <ShotRows rows={about} after={extras} />

  {#if nights.length && why !== 'dark'}
    <h3>Change the filter or exposure</h3>
    <label>
      Filter
      <select value={filter?.id ?? ''} onchange={(event) => onfilter(event.currentTarget.value)}>
        {#if !filter}<option value="" disabled>Choose a filter</option>{/if}
        {#each wheel as { id, name } (id)}
          <option value={id}>{name}{id === best?.id ? ' (suits it best)' : ''}</option>
        {/each}
      </select>
    </label>
    <ExposureFields
      {subSec}
      dropC={several ? undefined : (night?.dropC ?? 0)}
      dropNote={night?.dropNote}
      {onsubsec}
      ondrop={(dropC) => night && ondrop(dropC, night.date)}
    />
    {#if !several}{@render forecast?.()}{/if}
    <p class="muted">
      The frames leave time for setup, dithering and refocusing, counted as on Tonight. The exposure length is the one
      Tonight uses, and changes there too.
    </p>
  {/if}
</section>

<style>
  section {
    max-width: 520px;
  }
  h3 {
    margin: 20px 0 4px;
    font-size: 1rem;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
  }
  .copy {
    margin-top: 8px;
  }
  .jump {
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  label {
    display: block;
    margin-bottom: 12px;
  }
  select {
    display: block;
    width: 100%;
    min-height: 44px;
    padding: 8px 12px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
</style>
