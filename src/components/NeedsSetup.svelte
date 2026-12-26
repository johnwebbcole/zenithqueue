<script>
  /** @type {{ hasSite: boolean, hasTrees: boolean, to: string }} */
  const { hasSite, hasTrees, to } = $props()

  const missing = $derived([!hasSite && 'your site', !hasTrees && 'your tree line'].filter(Boolean).join(' and '))
</script>

<p>To {to}, ZenithQueue needs {missing}.</p>
<p><a href="#setup">Set up under Horizon and gear</a></p>
