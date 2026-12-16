import { useEffect, useMemo, useState } from 'react'
import { usesExclusiveAudio } from '../../../shared/media-rules.mjs'
import { multiplayer, solo } from '../../../shared/catalog.mjs'
import MediaPlayer from './MediaPlayer'
import { ClubContext, useClub } from './club-state'
import { ClubIcon } from './ClubIcon'
import Notifications from './Notifications'
import './notifications.css'
function savedTheme() {
  try {
    return localStorage.getItem('afterhours-theme') === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}
export function ClubProvider({ children }) {
  const [theme, setTheme] = useState(savedTheme),
    [playerOpen, setPlayerOpen] = useState(false),
    [activeGame, setActiveGame] = useState('hub')
  const exclusive = usesExclusiveAudio(activeGame, [...multiplayer, ...solo])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('afterhours-theme', theme)
    } catch {}
    document
      .querySelectorAll('iframe[data-club-game]')
      .forEach((frame) =>
        frame.contentWindow?.postMessage({ type: 'afterhours-theme', theme }, location.origin),
      )
  }, [theme])
  const value = useMemo(
    () => ({ theme, setTheme, playerOpen, setPlayerOpen, setActiveGame, exclusive }),
    [theme, playerOpen, exclusive],
  )
  return (
    <ClubContext.Provider value={value}>
      {children}
      <MediaPlayer open={playerOpen} onToggle={() => setPlayerOpen((value) => !value)} exclusive={exclusive} />
    </ClubContext.Provider>
  )
}
export function ClubControls() {
  const { theme, setTheme, setPlayerOpen, playerOpen, exclusive } = useClub()
  return (
    <div className="club-controls">
      <Notifications />
      <button
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        title="Change theme"
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      >
        <ClubIcon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
        <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
      </button>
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
