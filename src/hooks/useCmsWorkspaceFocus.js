import { useEffect, useRef } from 'react'

export default function useCmsWorkspaceFocus(workspaceOpen) {
  const listTitle = useRef(null)
  const workspaceTitle = useRef(null)
  const openerId = useRef(null)

  useEffect(() => {
    if (workspaceOpen) {
      workspaceTitle.current?.focus()
    } else if (openerId.current) {
      const opener = document.getElementById(openerId.current) || listTitle.current
      opener?.focus()
      openerId.current = null
    }
  }, [workspaceOpen])

  return { listTitle, workspaceTitle, openerId }
}
