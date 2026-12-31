<script>
  /**
   * The choice to let an AI agent in this browser use the app, and what it could learn if so (D-48).
   * `refused` is whether the browser wouldn't take some of the tools.
   * @type {{ on: boolean, refused: boolean, onchange: (on: boolean) => void }}
   */
  const { on, refused, onchange } = $props()

  const uid = $props.id()
</script>

<section>
  <h2>AI agents</h2>
  <label>
    <input
      type="checkbox"
      checked={on}
      aria-describedby="{uid}-about"
      onchange={(event) => onchange(event.currentTarget.checked)}
    />
    Let an AI agent use this app
  </label>
  <div id="{uid}-about" class="muted">
    <p>
      An agent in this browser can then change your site, scopes and filters, set a night’s seeing and scope, and read
      your plans. What it reads may go to the company that runs it. Each change shows a notice with Undo.
    </p>
    <p>
      No tool gives it your site’s position or your tree line. But from the times in a plan it can work out roughly
      where you are, to about 10 km from one night and about 1 km from many, and get a hint of your trees. An agent that
      can read the page itself may still see what is on screen, such as your position here.
    </p>
  </div>
  <p role="status">
    {#if on && refused}
      This browser wouldn’t take some of the tools, so an agent may not be able to use them all. Turn this off and on to
      try again.
    {/if}
  </p>
</section>

<style>
  label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    cursor: pointer;
  }
  input {
    flex: none;
    width: 22px;
    height: 22px;
    margin: 0;
    accent-color: var(--accent);
  }
  div {
    max-width: 600px;
  }
  p {
    margin: 0 0 8px;
  }
  p:empty {
    margin: 0;
  }
</style>
