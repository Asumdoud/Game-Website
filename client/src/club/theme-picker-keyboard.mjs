function isEditableTarget(target) {
  if (!target) return false
  if (target.isContentEditable) return true

  const tagName = target.tagName?.toLowerCase()
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true
  }

  if (target.getAttribute?.('role') === 'textbox') return true
  return Boolean(
    target.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]'),
  )
}

export function themePickerKeyAction(event, isOpen) {
  if (!event || event.defaultPrevented || event.isComposing) return null
  if (event.altKey || event.ctrlKey || event.metaKey) return null

  if (!isOpen && event.key?.toLowerCase() === 't' && !isEditableTarget(event.target)) {
    return 'open'
  }

  if (!isOpen) return null
  if (event.key === 'Escape') return 'close'
  if (event.key === 'ArrowLeft') return 'previous'
  if (event.key === 'ArrowRight') return 'next'
  if (event.key === 'Enter') return 'select'
  return null
}
