<script>
  /**
   * Whether the browser may clear what is saved here. Nothing shows where it can't say.
   * @type {{ kept: boolean | null }}
   */
  const { kept } = $props()
</script>

{#if kept !== null}
  <p class="muted" aria-live="polite">
    {#if kept}
      This browser has agreed to keep your settings and saved pictures. Still export a backup.
    {:else}
      This browser hasn’t agreed to keep your settings and saved pictures, so it may clear them. Add the
      app to your home screen, and export a backup.
    {/if}
  </p>
{/if}
