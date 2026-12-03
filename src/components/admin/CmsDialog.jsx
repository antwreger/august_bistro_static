import { useEffect, useRef } from 'react'

export default function CmsDialog({ children, titleId, onClose, opener, busy, closeOnBackdrop = false }) {
  const dialog = useRef(null)

  useEffect(() => {
    const modal = dialog.current
    const previousFocus = opener || document.activeElement
    modal.showModal()
    return () => {
      modal.close()
      previousFocus?.focus()
    }
  }, [opener])

  return (
    <dialog ref={dialog} className="bottle-editor-dialog cms-editor-dialog" aria-labelledby={titleId}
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
