import { createContext, useContext, useEffect } from 'react'
export const ClubContext = createContext(null)
export const useClub = () => useContext(ClubContext)
export function useGameAudioFocus(id) {
  const { setActiveGame } = useClub()
  useEffect(() => {
    setActiveGame(id)
    return () => setActiveGame('hub')
  }, [id, setActiveGame])
}
