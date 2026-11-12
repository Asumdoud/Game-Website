import { useEffect, useRef, useState } from 'react'
export default function DrawingCanvas({
  strokes = [],
  onStroke,
  onClear,
  onUndo,
  readOnly = false,
  label = 'Drawing board',
}) {
  const ref = useRef(null),
    active = useRef(null),
    [color, setColor] = useState('#222222'),
    [width, setWidth] = useState(5)
  function paint(stroke, context) {
    const c = context || ref.current?.getContext('2d')
    if (!c) return
    c.strokeStyle = stroke.color
    c.fillStyle = stroke.color
    c.lineWidth = stroke.width
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    stroke.points.forEach(([x, y], i) =>
      i ? c.lineTo(x * 800, y * 500) : c.moveTo(x * 800, y * 500),
    )
    if (stroke.points.length === 1) {
      const [x, y] = stroke.points[0]
      c.arc(x * 800, y * 500, stroke.width / 2, 0, 2 * Math.PI)
      c.fill()
    } else c.stroke()
  }
  useEffect(() => {
    const c = ref.current.getContext('2d')
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 800, 500)
    strokes.forEach((s) => paint(s, c))
    if (active.current) paint(active.current, c)
  }, [strokes])
  function point(e) {
    const r = ref.current.getBoundingClientRect()
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ]
  }
  function end(e) {
    if (!active.current) return
    onStroke?.(active.current)
    active.current = null
    if (ref.current.hasPointerCapture(e.pointerId)) ref.current.releasePointerCapture(e.pointerId)
  }
  return (
    <div className="drawing-area">
      {!readOnly && (
        <div className="brush-tools">
          <label>
            Ink{' '}
            <input
              aria-label="Ink color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </label>
          <label>
            Brush{' '}
            <input
              aria-label="Brush width"
              type="range"
              min="1"
              max="30"
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
            />
          </label>
          <button onClick={onUndo}>Undo</button>
          <button onClick={() => setColor('#ffffff')}>Eraser</button>
          <button onClick={onClear}>Clear</button>
        </div>
      )}
      <canvas
        ref={ref}
        width="800"
        height="500"
        aria-label={label}
        role="img"
        style={{ touchAction: readOnly ? 'auto' : 'none' }}
        onPointerDown={(e) => {
          if (readOnly) return
          e.preventDefault()
          ref.current.setPointerCapture(e.pointerId)
          active.current = { color, width, points: [point(e)] }
          paint(active.current)
        }}
        onPointerMove={(e) => {
          if (!active.current) return
          active.current.points.push(point(e))
          paint(active.current)
          if (active.current.points.length >= 250) {
            const last = active.current.points.at(-1)
            onStroke?.(active.current)
            active.current = { color, width, points: [last] }
          }
        }}
        onPointerUp={end}
        onPointerCancel={end}
      />
    </div>
  )
}
