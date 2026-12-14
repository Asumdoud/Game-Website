export function parseAllowedOrigins(value) {
  return String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .map((origin) => origin.replace(/\/+$/, ''))
    .map((origin) => {
      if (!origin.includes('://') && (origin.includes('*') || /^[^/]+/.test(origin)))
        return `https://${origin}`
      return origin
    })
    .filter(Boolean)
}

function previewProjectHostname(hostname) {
  const lower = hostname.toLowerCase()
  for (const suffix of ['pages.dev', 'workers.dev']) {
    const marker = `.${suffix}`
    if (lower.endsWith(marker)) {
      const before = lower.slice(0, -marker.length)
      const labels = before.split('.').filter(Boolean)
      if (labels.length)
        return `${labels.at(-1)}.${suffix}`
    }
  }
  return null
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
      (incoming.hostname.endsWith(`.${base.hostname}`) || incoming.hostname === base.hostname)
    ) return true

    if (incoming.protocol === 'https:' && base.protocol === 'https:') {
      const incomingProject = previewProjectHostname(incoming.hostname)
      const baseProject = previewProjectHostname(base.hostname)
      if (incomingProject && baseProject && incomingProject === baseProject) return true
    }
  }

  return false
}
