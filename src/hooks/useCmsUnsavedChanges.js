import { useEffect } from 'react'

export function confirmDiscardChanges(dirty) {
  return !dirty || window.confirm('Du har osparade ändringar. Vill du lämna utan att spara?')
}

export default function useCmsUnsavedChanges(dirty, onDirtyChange) {
  useEffect(() => {
    onDirtyChange?.(dirty)
    if (!dirty) return

    function beforeUnload(event) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      onDirtyChange?.(false)
    }
  }, [dirty, onDirtyChange])
}
