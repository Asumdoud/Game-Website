import assert from 'node:assert/strict'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

async function loadThemeApi() {
  const api = await import('./club-themes.mjs').catch(() => null)
  assert.ok(api, 'shared club theme behavior should be available')
  return api
}

test('theme presets expose the Wish Shelf theme order and distinct names', async () => {
  const { CLUB_THEMES, THEME_CHOICES } = await loadThemeApi()
  const expectedIds = [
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
  ]

  assert.deepEqual(CLUB_THEMES.map(({ id }) => id), expectedIds)
  assert.equal(new Set(CLUB_THEMES.map(({ name }) => name)).size, 22)
  assert.equal(THEME_CHOICES[0].id, 'device')
})

test('stored legacy themes migrate and unknown choices fall back to device', async () => {
  const { normalizeThemeChoice } = await loadThemeApi()

  assert.equal(normalizeThemeChoice('light'), 'white')
  assert.equal(normalizeThemeChoice('dark'), 'tokyo-night')
  assert.equal(normalizeThemeChoice('nord'), 'nord')
  assert.equal(normalizeThemeChoice('not-a-theme'), 'device')
  assert.equal(normalizeThemeChoice(null), 'device')
})

test('device theme resolves to white or Tokyo Night and every preset has app tokens', async () => {
  const { CLUB_THEMES, resolveThemeId } = await loadThemeApi()
  const expectedTokens = [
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
  ]

  assert.equal(resolveThemeId('device', false), 'white')
  assert.equal(resolveThemeId('device', true), 'tokyo-night')
  assert.equal(resolveThemeId('rose-pine', true), 'rose-pine')
  for (const theme of CLUB_THEMES) {
    assert.ok(['light', 'dark'].includes(theme.scheme), `${theme.id} has a color scheme`)
    for (const token of expectedTokens)
      assert.equal(typeof theme.tokens[token], 'string', `${theme.id} defines ${token}`)
  }
})

test('applying a theme updates the root scheme and shared palette tokens', async () => {
  const { applyClubTheme } = await loadThemeApi()
  const values = new Map()
  const root = {
    dataset: {},
    style: {
      colorScheme: '',
      setProperty(name, value) {
        values.set(name, value)
      },
    },
  }

  const applied = applyClubTheme(root, 'nord')

  assert.equal(applied.id, 'nord')
  assert.equal(root.dataset.theme, 'dark')
  assert.equal(root.dataset.palette, 'nord')
  assert.equal(root.dataset.colorScheme, 'dark')
  assert.equal(root.style.colorScheme, 'dark')
  assert.equal(values.get('--club-bg'), '#2e3440')
  assert.equal(values.get('--club-accent'), '#81a1c1')
})

test('theme picker carousel movement wraps at both ends', async () => {
  const { stepThemeIndex } = await loadThemeApi()

  assert.equal(stepThemeIndex(0, -1, 22), 21)
  assert.equal(stepThemeIndex(21, 1, 22), 0)
  assert.equal(stepThemeIndex(7, 1, 22), 8)
})

test('theme bootstrap applies the saved local theme before a standalone page paints', async () => {
  const { themeBootstrapScript } = await loadThemeApi()
  const values = new Map()
  const root = {
    dataset: {},
    style: {
      colorScheme: '',
      setProperty(name, value) {
        values.set(name, value)
      },
    },
  }
  const context = {
    document: { documentElement: root },
    localStorage: { getItem: () => 'lupine' },
    matchMedia: () => ({ matches: true }),
  }

  runInNewContext(themeBootstrapScript(), context)

  assert.equal(root.dataset.theme, 'light')
  assert.equal(root.dataset.palette, 'lupine')
  assert.equal(root.dataset.colorScheme, 'light')
  assert.equal(root.style.colorScheme, 'light')
  assert.equal(values.get('--club-bg'), '#fafafa')
  assert.equal(values.get('--club-accent'), '#3264eb')
})

test('theme bootstrap follows the device preference when no user choice is stored', async () => {
  const { themeBootstrapScript } = await loadThemeApi()
  const root = {
    dataset: {},
    style: { colorScheme: '', setProperty() {} },
  }
  const context = {
    document: { documentElement: root },
    localStorage: { getItem: () => null },
    matchMedia: () => ({ matches: false }),
  }

  runInNewContext(themeBootstrapScript(), context)

  assert.equal(root.dataset.theme, 'light')
  assert.equal(root.dataset.palette, 'white')
  assert.equal(root.dataset.colorScheme, 'light')
})
