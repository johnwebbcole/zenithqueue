<script>
  /** @type {{ hasSite: boolean, hasTrees: boolean, to: string, link?: string }} */
  const { hasSite, hasTrees, to, link = 'Set up under Horizon and gear' } = $props()

  const missing = $derived([!hasSite && 'your site', !hasTrees && 'your tree line'].filter(Boolean).join(' and '))
</script>

<p>To {to}, ZenithQueue needs {missing}.</p>
<p><a href="#setup">{link}</a></p>
