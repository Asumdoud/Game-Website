import { useEffect, useRef, useState } from 'react'
// Presentation only: the authoritative score is always the accessible value.
export default function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(value),
    shown = useRef(value)
  useEffect(() => {
    const from = shown.current,
      to = Number(value) || 0,
      duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420
    let frame, start
    const tick = (time) => {
      start ??= time
      const t = duration ? Math.min(1, (time - start) / duration) : 1
      shown.current = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)))
      setDisplay(shown.current)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return (
    <span className="animated-number">
      <span aria-hidden="true">{display.toLocaleString()}</span>
      <span className="sr-only">{value.toLocaleString()}</span>
    </span>
  )
}
