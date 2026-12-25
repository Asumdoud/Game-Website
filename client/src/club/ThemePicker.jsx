import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { CLUB_THEMES, stepThemeIndex } from '../../../shared/club-themes.mjs'
import { useClub } from './club-state'
import { themePickerKeyAction } from './theme-picker-keyboard.mjs'
import './theme-picker.css'

const deviceChoice = { id: 'device', name: 'Use device theme', device: true }
const carouselItems = [deviceChoice, ...CLUB_THEMES]
const visibleOffsets = [-2, -1, 0, 1, 2]

export default function ThemePicker({ onSelect }) {
  const { theme, themeChoice } = useClub()
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const dialogRef = useRef(null)
  const openerRef = useRef(null)
  const centerRef = useRef(null)
  const pointerStartRef = useRef(null)
  const swipedRef = useRef(false)
  const currentItem = carouselItems[index]

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      centerRef.current?.focus({ preventScroll: true })
    } else if (!open && dialog.open) {
      dialog.close()
      if (openerRef.current?.isConnected) {
        openerRef.current.focus({ preventScroll: true })
      }
    }
  }, [open])

  function move(step) {
    setIndex((current) => stepThemeIndex(current, step, carouselItems.length))
  }

  function choose(id) {
    onSelect(id)
    setOpen(false)
  }

  useEffect(() => {
    if (open) centerRef.current?.focus({ preventScroll: true })
  }, [index, open])

  useEffect(() => {
    const attachedDocuments = new Set()
    const frameLoadHandlers = new Map()
    let frameObserver

    function attachDocument(targetDocument) {
      if (!targetDocument || attachedDocuments.has(targetDocument)) return
      attachedDocuments.add(targetDocument)
      targetDocument.addEventListener('keydown', handleKeyDown)
    }

    function attachFrames() {
      for (const frame of document.querySelectorAll('iframe[data-club-game]')) {
        if (frameLoadHandlers.has(frame)) continue
        const attachFrameDocument = () => {
          try {
            attachDocument(frame.contentDocument)
          } catch {
            // Cross-origin game frames do not share the app's keyboard shortcut.
          }
        }
        frame.addEventListener('load', attachFrameDocument)
        frameLoadHandlers.set(frame, attachFrameDocument)
        attachFrameDocument()
      }
    }

    function handleKeyDown(event) {
      const action = themePickerKeyAction(event, open)
      if (!action) return
      event.preventDefault()

      if (action === 'open') {
        openerRef.current = document.activeElement
        const savedIndex = carouselItems.findIndex(({ id }) => id === themeChoice)
        setIndex(Math.max(0, savedIndex))
        setOpen(true)
      } else if (action === 'close') {
        setOpen(false)
      } else if (action === 'previous') {
        setIndex((current) => stepThemeIndex(current, -1, carouselItems.length))
      } else if (action === 'next') {
        setIndex((current) => stepThemeIndex(current, 1, carouselItems.length))
      } else if (action === 'select') {
        onSelect(carouselItems[index].id)
        setOpen(false)
      }
    }

    attachDocument(document)
    attachFrames()
    if (typeof MutationObserver !== 'undefined') {
      frameObserver = new MutationObserver(attachFrames)
      frameObserver.observe(document.documentElement, { childList: true, subtree: true })
    }

    return () => {
      frameObserver?.disconnect()
      for (const targetDocument of attachedDocuments) {
        targetDocument.removeEventListener('keydown', handleKeyDown)
      }
      for (const [frame, handler] of frameLoadHandlers) {
        frame.removeEventListener('load', handler)
      }
    }
  }, [index, onSelect, open, themeChoice])

  function handlePointerDown(event) {
    if (event.pointerType === 'touch') {
      pointerStartRef.current = event.clientX
      swipedRef.current = false
    }
  }

  function handlePointerUp(event) {
    if (pointerStartRef.current === null) return
    const delta = event.clientX - pointerStartRef.current
    pointerStartRef.current = null
    if (Math.abs(delta) > 44) {
      swipedRef.current = true
      move(delta < 0 ? 1 : -1)
    }
  }

  return createPortal(
    <dialog
      ref={dialogRef}
      className="theme-picker-dialog"
      aria-labelledby="theme-picker-title"
      onCancel={(event) => {
        event.preventDefault()
        setOpen(false)
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false)
      }}
    >
      <section className="theme-picker-surface">
        <h2 className="visually-hidden" id="theme-picker-title">Choose a theme</h2>
        <button
          className="theme-picker-close"
          type="button"
          aria-label="Close theme picker"
          onClick={() => setOpen(false)}
        >
          <X size={20} aria-hidden="true" />
        </button>

        <div
          className="theme-picker-stage"
          role="group"
          aria-label="Theme previews"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            pointerStartRef.current = null
          }}
          onClickCapture={(event) => {
            if (swipedRef.current) {
              swipedRef.current = false
              event.preventDefault()
              event.stopPropagation()
            }
          }}
        >
          {visibleOffsets.map((offset) => {
            const card = carouselItems[
              stepThemeIndex(index, offset, carouselItems.length)
            ]
            const centered = offset === 0
            const screenshotTheme = card.device ? theme : card
            return (
              <button
                key={card.id}
                ref={centered ? centerRef : null}
                className={`theme-preview-slide${centered ? ' is-centered' : ''}`}
                type="button"
                style={{
                  ...(card.device ? theme.tokens : card.tokens),
                  transform: `translate(-50%, -50%) translateX(${offset * 48}%) scale(${centered ? 1 : 0.84})`,
                  zIndex: 5 - Math.abs(offset),
                }}
                aria-label={`${centered ? 'Select' : 'Preview'} ${card.name}`}
                aria-current={card.id === themeChoice ? 'true' : undefined}
                onClick={() => (centered ? choose(card.id) : move(offset))}
              >
                <img
                  className="theme-preview-image"
                  src={`/theme-previews/${screenshotTheme.id}.webp`}
                  alt=""
                  draggable="false"
                />
              </button>
            )
          })}

          <button
            className="theme-picker-arrow previous"
            type="button"
            aria-label="Previous theme"
            onClick={() => move(-1)}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <button
            className="theme-picker-arrow next"
            type="button"
            aria-label="Next theme"
            onClick={() => move(1)}
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>

        <div className="theme-picker-caption" aria-live="polite" aria-atomic="true">
          <span className="theme-picker-name">{currentItem.name}</span>
          {currentItem.device && <span className="theme-picker-current">Currently {theme.name}</span>}
          <span className="theme-picker-hint">← → browse <span aria-hidden="true">·</span> Enter select <span aria-hidden="true">·</span> Esc close</span>
        </div>
      </section>
    </dialog>,
    document.body,
  )
}
