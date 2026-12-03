export default function CmsSaveButton({ saving, disabled, onClick }) {
  return (
    <button type={onClick ? 'button' : 'submit'} className="btn-primary"
      disabled={saving || disabled} onClick={onClick}>
      {saving ? 'Sparar…' : 'Spara'}
    </button>
  )
}
