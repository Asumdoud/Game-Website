export function parseByteRange(header, size) {
  if (header === undefined) return null
  if (typeof header !== 'string' || !header.startsWith('bytes=') || header.includes(','))
    return { invalid: true }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2])) return { invalid: true }
  let start = Number(match[1]), end = match[2] ? Number(match[2]) : size - 1
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return { invalid: true }
    start = Math.max(0, size - suffix)
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start)
    return { invalid: true }
  return { start, end: Math.min(end, size - 1) }
}

export function sendBuffer(req, res, buffer, contentType) {
  const range = parseByteRange(req.headers.range, buffer.length)
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Type', contentType)
  if (range?.invalid) {
    res.setHeader('Content-Range', `bytes */${buffer.length}`)
    return res.status(416).end()
  }
  if (range) {
    res.status(206)
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${buffer.length}`)
    res.setHeader('Content-Length', range.end - range.start + 1)
    return res.end(buffer.subarray(range.start, range.end + 1))
  }
  res.setHeader('Content-Length', buffer.length)
  return res.end(buffer)
}
