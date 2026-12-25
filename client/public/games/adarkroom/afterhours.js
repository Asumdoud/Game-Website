/* Shared theme bridge for the locally hosted game. No parent media credentials are used. */
(function () {
  const themes = new Set([
    'catppuccin',
    'catppuccin-latte',
    'ethereal',
    'everforest',
    'flexoki-light',
    'gruvbox',
    'hackerman',
    'kanagawa',
    'last-horizon',
    'lumon',
    'lupine',
    'matte-black',
    'miasma',
    'nord',
    'osaka-jade',
    'retro-82',
    'ristretto',
    'rose-pine',
    'solitude',
    'tokyo-night',
    'vantablack',
    'white',
  ])
  const lightThemes = new Set([
    'catppuccin-latte',
    'flexoki-light',
    'lupine',
    'rose-pine',
    'white',
  ])
  const tokenNames = [
    '--club-bg',
    '--club-panel',
    '--club-raised',
    '--club-input',
    '--club-text',
    '--club-muted',
    '--club-accent',
    '--club-accent-ink',
    '--club-border',
    '--club-playfield',
    '--club-focus',
    '--line',
    '--surface',
    '--accent',
  ]
  const root = document.documentElement

  function resolveStoredTheme() {
    let choice = 'device'
    try {
      choice = localStorage.getItem('afterhours-theme') || 'device'
    } catch {}
    if (choice === 'light') choice = 'white'
    if (choice === 'dark') choice = 'tokyo-night'
    if (choice !== 'device' && !themes.has(choice)) choice = 'device'
    if (choice === 'device') {
      let dark = true
      try {
        dark = matchMedia('(prefers-color-scheme: dark)').matches
      } catch {}
      choice = dark ? 'tokyo-night' : 'white'
    }
    return choice
  }

  function apply(theme, scheme, tokens) {
    if (!themes.has(theme)) return
    const colorScheme = scheme === 'light' || lightThemes.has(theme) ? 'light' : 'dark'
    root.dataset.theme = colorScheme
    root.dataset.palette = theme
    root.dataset.colorScheme = colorScheme
    root.style.colorScheme = colorScheme
    if (!tokens || typeof tokens !== 'object') return
    for (const name of tokenNames) {
      if (typeof tokens[name] === 'string') root.style.setProperty(name, tokens[name])
    }
  }

  apply(resolveStoredTheme())
  window.addEventListener('message', function (event) {
    if (
      event.origin !== location.origin ||
      event.source !== parent ||
      event.data?.type !== 'afterhours-theme'
    )
      return
    apply(event.data.theme, event.data.scheme, event.data.tokens)
  })
})()
