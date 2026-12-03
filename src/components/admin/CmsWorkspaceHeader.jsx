import { useLayoutEffect, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import CmsPageHeader from './CmsPageHeader'

export default function CmsWorkspaceHeader({ title, titleRef, onBack, busy }) {
  const header = useRef(null)

  useLayoutEffect(() => {
    titleRef.current?.focus({ preventScroll: true })
    header.current?.closest('.cms-workspace-scroll')?.scrollTo({ top: 0, behavior: 'instant' })
  }, [titleRef])

  return <div ref={header}>
    <CmsPageHeader title={title} titleRef={titleRef}>
      <button type="button" className="btn-secondary cms-back-button" disabled={busy} onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> Tillbaka till listan
      </button>
    </CmsPageHeader>
  </div>
}
