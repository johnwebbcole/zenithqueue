<script>
  import { OVERHEAD } from '../core/frames.js'
  import { GUESSES, NIGHTS_NEEDED } from '../core/overhead.js'

  /** @typedef {import('../core/overhead.js').Timing} Timing */

  /**
   * How long setup, dithering and refocusing take, measured from past nights beside each guess (D-31).
   * @type {{
   *   measured: import('../core/overhead.js').MeasuredOverhead,
   *   imported: boolean,
   *   guesses: string[],
   *   refocusGuess: number[],
   *   onguess: (timing: Timing, guess: boolean) => void,
   * }}
   *
   * `imported` says whether any hours file is in, `guesses` which timings stay at their guess, and
   * `refocusGuess` holds the minutes for each scope.
   */
  const { measured, imported, guesses, refocusGuess, onguess } = $props()

  const uid = $props.id()
  const tenth = (/** @type {number} */ value) => Math.round(value * 10) / 10
  const nightsText = (/** @type {number} */ count) => `${count} ${count === 1 ? 'night' : 'nights'}`

  const refocusText = $derived(
    refocusGuess.length ? `${[...new Set(refocusGuess)].join(' or ')} min` : 'the time you give each scope',
  )

  /** @type {{ timing: Timing, name: string, guess: string, unit: string }[]} */
  const timings = $derived([
    { timing: 'setupMin', name: 'Setup at each new target', guess: `${GUESSES.setupMin} min`, unit: 'min' },
    {
      timing: 'gapSec',
      name: 'Dithering and downloads, after each frame',
      guess: `${Math.round(100 * OVERHEAD)}% of the exposure`,
      unit: 's',
    },
    { timing: 'refocusMin', name: 'Each refocus', guess: refocusText, unit: 'min' },
  ])
  const rows = $derived(timings.map((row) => ({ ...row, ...measured[row.timing] })))
  const none = $derived(rows.every(({ nights }) => !nights))
</script>

<section>
  <h2>Measured times</h2>
  <p>
    The frame counts allow for these. Each starts as a guess, and is measured from when the frames in your hours file
    began, once {NIGHTS_NEEDED} nights show it.
  </p>
  {#if none}
    <p class="muted">
      {imported
        ? 'Your hours file shows none yet. If you imported it before the app measured times, import it again.'
        : 'Nothing is measured yet. Import your hours first.'}
    </p>
  {/if}
  <ul>
    {#each rows as { timing, name, guess, unit, value, nights, why } (timing)}
      <li>
        <strong id="{uid}-{timing}">{name}</strong>
        <p>
          Guess: {guess}.
          {#if value !== null}Measured: {tenth(value)} {unit}, from {nightsText(nights)}.{/if}
          {#if why === 'unclear'}
            No refocus could be told apart from dithering or other pauses, so the guess stays.
          {:else if why === 'few' && nights}
            That is too few, so the guess stays.
          {/if}
        </p>
        {#if why === null}
          <label>
            <input
              type="checkbox"
              checked={guesses.includes(timing)}
              aria-describedby="{uid}-{timing}"
              onchange={(event) => onguess(timing, event.currentTarget.checked)}
            />Use the guess
          </label>
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--line);
  }
  p {
    margin: 4px 0;
  }
  label {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
  input {
    width: 20px;
    height: 20px;
    margin: 0 10px 0 0;
  }
</style>
