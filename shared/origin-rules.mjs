export function parseAllowedOrigins(value) {
  return String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function originAllowed(origin, allowedOrigins) {
  if (!origin) return true

  let incoming
  try {
    incoming = new URL(origin)
  } catch {
    return false
  }

  for (const rule of allowedOrigins || []) {
    if (typeof rule !== 'string' || !rule) continue
    if (rule === '*') return true

    if (rule.includes('*')) {
      let pattern
      try {
        pattern = new URL(rule.replace('*', 'wildcard'))
      } catch {
        continue
      }
      if (incoming.protocol !== pattern.protocol) continue
      if (pattern.hostname.startsWith('wildcard')) {
        const suffix = pattern.hostname.slice('wildcard'.length)
        if (suffix && incoming.hostname.endsWith(suffix)) return true
      } else if (pattern.hostname === '*') {
        return true
      }
      continue
    }

    let base
    try {
      base = new URL(rule)
    } catch {
      continue
    }
    if (incoming.origin === base.origin) return true

    if (
      incoming.protocol === 'https:' &&
      base.protocol === 'https:' &&
      (base.hostname.endsWith('.pages.dev') || base.hostname.endsWith('.workers.dev')) &&
      incoming.hostname.endsWith(`.${base.hostname}`)
    ) return true
  }

  return false
}
