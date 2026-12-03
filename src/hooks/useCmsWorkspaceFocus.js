import { useEffect, useRef } from 'react'
import { focusCmsWorkspaceTarget } from '../utils/cmsWorkspaceFocus'

export default function useCmsWorkspaceFocus(workspaceOpen) {
  const listTitle = useRef(null)
  const workspaceTitle = useRef(null)
  const openerId = useRef(null)

  useEffect(() => {
    if (!workspaceOpen && openerId.current) {
      const opener = document.getElementById(openerId.current) || listTitle.current
      focusCmsWorkspaceTarget(opener)
      openerId.current = null
    }
  }, [workspaceOpen])

  return { listTitle, workspaceTitle, openerId }
}
