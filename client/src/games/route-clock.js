import { useEffect, useState } from 'react'
export function useRouteClock(serverNow) {
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    const receivedAt = Date.now()
    const timer = setInterval(() => setClock(serverNow ? serverNow + Date.now() - receivedAt : Date.now()), 100)
    return () => clearInterval(timer)
  }, [serverNow])
  return clock
}
