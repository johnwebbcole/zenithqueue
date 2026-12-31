<script>
  /**
   * What must be set up before a screen can do its work. Leave `hasFilter` out where none is needed.
   * @type {{ hasSite: boolean, hasTrees: boolean, hasScope: boolean, hasFilter?: boolean, to: string, link?: string }}
   */
  const { hasSite, hasTrees, hasScope, hasFilter = true, to, link = 'Set up under Horizon and gear' } = $props()

  const missing = $derived(
    [!hasSite && 'your site', !hasTrees && 'your tree line', !hasScope && 'a scope', !hasFilter && 'a filter']
      .filter(Boolean)
      .join(', ')
      // The last comma becomes "and".
      .replace(/, ([^,]*)$/, ' and $1'),
  )
</script>

<p>To {to}, ZenithQueue needs {missing}.</p>
<p><a href="#setup">{link}</a></p>
