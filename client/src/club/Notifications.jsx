import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'

function applicationKey(value) {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '='))
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

async function post(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw Error(result.error || 'Could not update notifications.')
  }
}

export default function Notifications() {
  const [enabled, setEnabled] = useState(false)
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return
    let active = true
    async function initialize() {
      const registration = await navigator.serviceWorker.register('/service-worker.js')
      const response = await fetch('/api/push/config')
      if (!response.ok) throw Error('Could not check notification availability.')
      const config = await response.json()
      const subscription = await registration.pushManager.getSubscription()
      if (active) setAvailable(config.available)
      if (config.available && subscription && Notification.permission === 'granted')
        await post('/api/push/subscription', subscription.toJSON())
      if (active) {
        setEnabled(Boolean(config.available && subscription && Notification.permission === 'granted'))
      }
    }
    initialize().catch((error) => {
      if (active) setMessage(error.message || 'Notifications are unavailable. Try reloading.')
    })
    return () => { active = false }
  }, [])

  async function toggle() {
    setBusy(true)
    setMessage('')
    try {
      if (!enabled && await Notification.requestPermission() !== 'granted')
        throw Error('Allow notifications in Chrome settings to enable them.')
      const registration = await navigator.serviceWorker.ready
      let subscription = await registration.pushManager.getSubscription()
      if (enabled && subscription) {
        await post('/api/push/unsubscribe', { endpoint: subscription.endpoint })
        if (!await subscription.unsubscribe()) throw Error('Chrome could not remove the subscription.')
        setEnabled(false)
      } else {
        const response = await fetch('/api/push/config')
        if (!response.ok) throw Error('Could not check notification availability.')
        const config = await response.json()
        if (!config.available) throw Error('Notifications are not configured on the server.')
        if (!subscription) subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationKey(config.publicKey),
        })
        await post('/api/push/subscription', subscription.toJSON())
        setEnabled(true)
        setMessage('Notifications are on, including messages from private rooms.')
      }
    } catch (error) {
      setMessage(error.message || 'Could not update notifications.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="notification-control">
      <summary aria-label="Notifications"><Bell size={16} aria-hidden="true" /><span>Notifications</span></summary>
      <div className="notification-panel">
        <p>Get alerts when someone comes online, creates a room, or sends a message. This includes chat from all rooms, even private rooms.</p>
        <button onClick={toggle} disabled={busy || (!available && !enabled)} aria-pressed={enabled}>
          {enabled ? 'Turn off notifications' : 'Enable notifications'}
        </button>
        {!available && <p>Notifications are unavailable until the server is configured.</p>}
        <p role="status">{message}</p>
      </div>
    </details>
  )
}
