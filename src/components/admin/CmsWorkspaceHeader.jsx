import { ArrowLeft } from 'lucide-react'
import CmsPageHeader from './CmsPageHeader'

export default function CmsWorkspaceHeader({ title, titleRef, backLabel, onBack, busy }) {
  return <CmsPageHeader title={title} titleRef={titleRef}>
    <button type="button" className="cms-back-button" disabled={busy} onClick={onBack}>
      <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
    </button>
  </CmsPageHeader>
}
