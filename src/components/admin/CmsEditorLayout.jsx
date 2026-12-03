import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'

export default function CmsEditorLayout({ children, preview, previewLabel = 'Förhandsvisning' }) {
  const previewId = useId()
  const [previewOpen, setPreviewOpen] = useState(false)

  return (
    <div className="split-layout cms-editor-layout">
      <div className="cms-preview-control">
        <button type="button" className="btn-secondary cms-preview-toggle"
          aria-controls={previewId} aria-expanded={previewOpen}
          onClick={() => setPreviewOpen(open => !open)}>
          {previewOpen ? 'Dölj förhandsvisning' : 'Visa förhandsvisning'}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="cms-editor-fields">{children}</div>
      <aside className="cms-preview-panel" aria-label="Förhandsvisning" data-open={previewOpen}>
        <h2 className="cms-preview-label">{previewLabel}</h2>
        <div id={previewId} className="cms-public-preview" data-open={previewOpen}>
          {preview}
        </div>
      </aside>
    </div>
  )
}
