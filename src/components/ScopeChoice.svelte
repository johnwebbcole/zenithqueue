<script>
  /**
   * The scope to look through. Looking doesn't choose it for the night (D-3).
   * @type {{ rigs: import('../core/gear.js').Rig[], rigId: string, onchange: (rigId: string) => void }}
   */
  const { rigs, rigId, onchange } = $props()

  const uid = $props.id()
</script>

<fieldset>
  <legend>Scope</legend>
  {#each rigs as { id, name } (id)}
    <label>
      <input type="radio" name="{uid}-scope" value={id} checked={id === rigId} onchange={() => onchange(id)} />{name}
    </label>
  {/each}
</fieldset>
