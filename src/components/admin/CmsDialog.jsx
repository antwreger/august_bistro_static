import { useEffect, useRef } from 'react'

export default function CmsDialog({ children, titleId, descriptionId, className = '', onClose, opener, busy, paused = false, closeOnBackdrop = false }) {
  const dialog = useRef(null)

  useEffect(() => {
    if (paused) return
    const modal = dialog.current
    const previousFocus = opener || document.activeElement
    modal.showModal()
    return () => {
      modal.close()
      previousFocus?.focus()
    }
  }, [opener, paused])

  return (
    <dialog ref={dialog} className={`bottle-editor-dialog cms-editor-dialog ${className}`}
      aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={event => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClick={event => {
        if (closeOnBackdrop && !busy && event.target === event.currentTarget) onClose()
      }}>
      {children}
    </dialog>
  )
}
