import { useCmsWriteLock } from './cmsWriteLock'

export default function CmsSaveButton({ saving, disabled, onClick }) {
  const writeLock = useCmsWriteLock()
  return (
    <button type={onClick ? 'button' : 'submit'} className="btn-primary"
      disabled={saving || disabled || !!writeLock} title={writeLock || undefined}
      aria-describedby={writeLock ? 'cms-publication-details' : undefined} onClick={onClick}>
      {saving ? 'Sparar…' : 'Spara'}
    </button>
  )
}
