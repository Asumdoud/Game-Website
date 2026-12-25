export const THEME_STORAGE_KEY = 'afterhours-theme'

const preset = (
  id,
  name,
  scheme,
  bg,
  panel,
  raised,
  input,
  text,
  muted,
  accent,
  accentInk,
  border,
  playfield,
  focus,
) => ({
  id,
  name,
  scheme,
  tokens: {
    '--club-bg': bg,
    '--club-panel': panel,
    '--club-raised': raised,
    '--club-input': input,
    '--club-text': text,
    '--club-muted': muted,
    '--club-accent': accent,
    '--club-accent-ink': accentInk,
    '--club-border': border,
    '--club-playfield': playfield,
    '--club-focus': focus,
    '--line': border,
    '--surface': panel,
    '--accent': accent,
  },
})

export const CLUB_THEMES = Object.freeze([
  preset('catppuccin', 'Catppuccin', 'dark', '#1e1e2e', '#282839', '#313244', '#101019', '#cdd6f4', '#9399b2', '#89b4fa', '#0c0e10', '#585b70', '#161622', '#d2e2fd'),
  preset('catppuccin-latte', 'Catppuccin Latte', 'light', '#eff1f5', '#f8f9fb', '#e3e4e8', '#d7d8dc', '#4c4f69', '#5c5f77', '#1e66f5', '#fff', '#acb0be', '#e3e4e8', '#103887'),
  preset('ethereal', 'Ethereal', 'dark', '#060b1e', '#0c122c', '#131a3a', '#030610', '#ffcead', '#b6a6b2', '#7d82d9', '#0c0e10', '#6d7db6', '#040816', '#ced0f1'),
  preset('everforest', 'Everforest', 'dark', '#2d353b', '#303a40', '#343f44', '#181d20', '#d3c6aa', '#918f84', '#7fbbb3', '#0c0e10', '#475258', '#21272c', '#cee5e2'),
  preset('flexoki-light', 'Flexoki Light', 'light', '#fffcf0', '#f9f6ea', '#f2efe4', '#e5e2d8', '#100f0f', '#555450', '#205ea6', '#fff', '#b7b5ac', '#f2efe4', '#12345b'),
  preset('gruvbox', 'Gruvbox', 'dark', '#282828', '#32302f', '#3c3836', '#161616', '#d4be98', '#a89984', '#7daea3', '#0c0e10', '#665c54', '#1e1e1e', '#cee0dc'),
  preset('hackerman', 'Hackerman', 'dark', '#0b0c16', '#10121f', '#151828', '#06060c', '#ddf7ff', '#a4b2ca', '#82fb9c', '#0c0e10', '#2d3450', '#080910', '#d0fdd9'),
  preset('kanagawa', 'Kanagawa', 'dark', '#1f1f28', '#202838', '#223249', '#111116', '#dcd7ba', '#a7a492', '#dcd7ba', '#0c0e10', '#54546d', '#17171e', '#f2f0e5'),
  preset('last-horizon', 'Last Horizon', 'dark', '#0c0b0c', '#0c0b0c', '#0c0b0c', '#060606', '#fafcfb', '#a9a5a6', '#b59790', '#0c0e10', '#584e51', '#090809', '#e3d7d5'),
  preset('lumon', 'Lumon', 'dark', '#16242d', '#182836', '#1b2d40', '#0b1216', '#f2fcff', '#a0c1d8', '#8bc9eb', '#0c0e10', '#304860', '#101b21', '#d3eaf7'),
  preset('lupine', 'Lupine', 'light', '#fafafa', '#fff', '#ececec', '#dedede', '#000', '#484848', '#3264eb', '#fff', '#9e9e9e', '#ececec', '#1c3781'),
  preset('matte-black', 'Matte Black', 'dark', '#121212', '#181818', '#1e1e1e', '#090909', '#eaeaea', '#8a8a8a', '#e68e0d', '#0c0e10', '#333', '#0d0d0d', '#f6d4a3'),
  preset('miasma', 'Miasma', 'dark', '#222', '#272727', '#2c2c2c', '#121212', '#c2c2b0', '#8c8c82', '#78824b', '#0c0e10', '#666', '#191919', '#ccd0bb'),
  preset('nord', 'Nord', 'dark', '#2e3440', '#343b49', '#3b4252', '#191c23', '#d8dee9', '#9fa7b4', '#81a1c1', '#0c0e10', '#4c566a', '#222730', '#cfdbe7'),
  preset('osaka-jade', 'Osaka Jade', 'dark', '#111c18', '#1a2a22', '#23372b', '#090f0d', '#f7e8b2', '#969978', '#509475', '#0c0e10', '#53685b', '#0c1512', '#bcd6cb'),
  preset('retro-82', 'Retro 82', 'dark', '#05182e', '#081e37', '#0a2540', '#020c17', '#f6dcac', '#9ab69b', '#faa968', '#0c0e10', '#2a6b78', '#031222', '#fddec6'),
  preset('ristretto', 'Ristretto', 'dark', '#2c2525', '#342a28', '#3d2f2a', '#181414', '#e6d9db', '#aca1a2', '#f38d70', '#0c0e10', '#72696a', '#211b1b', '#fad4c9'),
  preset('rose-pine', 'Rosé Pine', 'light', '#faf4ed', '#fffaf3', '#ede7e1', '#e1dbd5', '#575279', '#676284', '#56949f', '#fff', '#cecacd', '#ede7e1', '#2f5157'),
  preset('solitude', 'Solitude', 'dark', '#101315', '#101315', '#101315', '#080a0b', '#cacccc', '#8a8d90', '#798186', '#0c0e10', '#4b4e55', '#0c0e10', '#cccfd1'),
  preset('tokyo-night', 'Tokyo Night', 'dark', '#1a1b26', '#1f2230', '#24283b', '#0e0e14', '#c0caf5', '#8b93b8', '#9ece6a', '#0c0e10', '#414868', '#13141c', '#daecc6'),
  preset('vantablack', 'Vantablack', 'dark', '#000', '#0d0d0d', '#1a1a1a', '#070707', '#fff', '#a8a8a8', '#8d8d8d', '#0c0e10', '#7a7a7a', '#090909', '#d4d4d4'),
  preset('white', 'White', 'light', '#fff', '#fff', '#f5f5f5', '#e8e8e8', '#000', '#4a4a4a', '#6e6e6e', '#fff', 'silver', '#f5f5f5', '#3c3c3c'),
])

export const THEME_CHOICES = Object.freeze([
  { id: 'device', name: 'Use device theme' },
  ...CLUB_THEMES.map(({ id, name }) => ({ id, name })),
])

const themeIds = new Set(CLUB_THEMES.map(({ id }) => id))
const themeById = new Map(CLUB_THEMES.map((theme) => [theme.id, theme]))

export function normalizeThemeChoice(choice) {
  if (choice === 'light') return 'white'
  if (choice === 'dark') return 'tokyo-night'
  return typeof choice === 'string' && themeIds.has(choice) ? choice : 'device'
}

export function resolveThemeId(choice, prefersDark = false) {
  const normalized = normalizeThemeChoice(choice)
  return normalized === 'device' ? (prefersDark ? 'tokyo-night' : 'white') : normalized
}

export function getThemePreset(themeId) {
  return themeById.get(resolveThemeId(themeId)) || themeById.get('tokyo-night')
}

export function applyClubTheme(root, choice, prefersDark = false) {
  const theme = themeById.get(resolveThemeId(choice, prefersDark))
  if (!root || !theme) return theme
  root.dataset.theme = theme.scheme
  root.dataset.palette = theme.id
  root.dataset.colorScheme = theme.scheme
  root.style.colorScheme = theme.scheme
  for (const [name, value] of Object.entries(theme.tokens)) root.style.setProperty(name, value)
  return theme
}

export function stepThemeIndex(index, step, length) {
  if (!Number.isInteger(length) || length < 1) return 0
  return ((index + step) % length + length) % length
}

export function themeBootstrapScript() {
  const data = JSON.stringify(
    CLUB_THEMES.map(({ id, scheme, tokens }) => ({ id, scheme, tokens })),
  ).replaceAll('<', '\\u003c')

  return `(function(){var themes=${data};var choice='device';try{var saved=localStorage.getItem('${THEME_STORAGE_KEY}');if(saved==='light')saved='white';if(saved==='dark')saved='tokyo-night';if(saved==='device'||themes.some(function(theme){return theme.id===saved}))choice=saved}catch(e){}var dark=true;try{dark=matchMedia('(prefers-color-scheme: dark)').matches}catch(e){}if(choice==='device')choice=dark?'tokyo-night':'white';var theme=themes.find(function(item){return item.id===choice})||themes.find(function(item){return item.id==='tokyo-night'});var root=document.documentElement;root.dataset.theme=theme.scheme;root.dataset.palette=theme.id;root.dataset.colorScheme=theme.scheme;root.style.colorScheme=theme.scheme;Object.keys(theme.tokens).forEach(function(name){root.style.setProperty(name,theme.tokens[name])})})();`
}
