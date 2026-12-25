import { useEffect, useMemo, useState } from 'react'
import { usesExclusiveAudio } from '../../../shared/media-rules.mjs'
import {
  applyClubTheme,
  getThemePreset,
  normalizeThemeChoice,
  resolveThemeId,
  THEME_STORAGE_KEY,
} from '../../../shared/club-themes.mjs'
import { multiplayer, solo } from '../../../shared/catalog.mjs'
import MediaPlayer from './MediaPlayer'
import { ClubContext, useClub } from './club-state'
import { ClubIcon } from './ClubIcon'
import Notifications from './Notifications'
import ThemePicker from './ThemePicker'
import './notifications.css'
function savedThemeChoice() {
  try {
    return normalizeThemeChoice(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'device'
  }
}
export function ClubProvider({ children }) {
  const [themeChoice, setThemeChoice] = useState(savedThemeChoice),
    [prefersDark, setPrefersDark] = useState(() => {
      try {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
      } catch {
        return true
      }
    }),
    [playerOpen, setPlayerOpen] = useState(false),
    [activeGame, setActiveGame] = useState('hub')
  const exclusive = usesExclusiveAudio(activeGame, [...multiplayer, ...solo])
  const theme = getThemePreset(resolveThemeId(themeChoice, prefersDark))
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const updatePreference = () => setPrefersDark(media.matches)
    const modernListener = typeof media.addEventListener === 'function'
    if (modernListener) media.addEventListener('change', updatePreference)
    else media.addListener?.(updatePreference)
    updatePreference()
    return () => {
      if (modernListener) media.removeEventListener('change', updatePreference)
      else media.removeListener?.(updatePreference)
    }
  }, [])
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY)
        setThemeChoice(normalizeThemeChoice(event.newValue))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  useEffect(() => {
    const appliedTheme = applyClubTheme(document.documentElement, themeChoice, prefersDark)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeChoice)
    } catch {}
    const message = {
      type: 'afterhours-theme',
      theme: appliedTheme.id,
      scheme: appliedTheme.scheme,
      tokens: appliedTheme.tokens,
    }
    document
      .querySelectorAll('iframe[data-club-game]')
      .forEach((frame) => frame.contentWindow?.postMessage(message, location.origin))
  }, [themeChoice, prefersDark])
  const value = useMemo(
    () => ({
      theme,
      themeChoice,
      setThemeChoice,
      playerOpen,
      setPlayerOpen,
      setActiveGame,
      exclusive,
    }),
    [theme, themeChoice, playerOpen, exclusive],
  )
  return (
    <ClubContext.Provider value={value}>
      {children}
      <MediaPlayer open={playerOpen} onToggle={() => setPlayerOpen((value) => !value)} exclusive={exclusive} />
    </ClubContext.Provider>
  )
}
export function ClubControls() {
  const { setThemeChoice, setPlayerOpen, playerOpen, exclusive } = useClub()
  return (
    <div className="club-controls">
      <Notifications />
      <ThemePicker onSelect={setThemeChoice} />
      {!exclusive && (
        <button
          aria-label="Open lobby music player"
          aria-expanded={playerOpen}
          aria-controls="club-player"
          title="Open lobby music player"
          onClick={() => setPlayerOpen(!playerOpen)}
        >
          <ClubIcon name="music" size={16} />
          <span>Music</span>
        </button>
      )}
      {import.meta.env.PROD && (
        <form method="post" action="/logout">
          <button aria-label="Sign out of the club">
            <ClubIcon name="log-out" size={16} />
            <span>Sign out</span>
          </button>
        </form>
      )}
    </div>
  )
}
