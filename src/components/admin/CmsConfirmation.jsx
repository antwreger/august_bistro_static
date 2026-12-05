import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { CircleAlert, Trash2 } from 'lucide-react'
import CmsDialog from './CmsDialog'

const Confirmation = createContext(null)

export function useCmsConfirm() {
  return useContext(Confirmation) || (async message => window.confirm(message))
}

export function useCmsDiscard() {
  const confirm = useCmsConfirm()
  return async dirty => !dirty || confirm('Du har osparade ändringar. Vill du lämna utan att spara?', 'Lämna utan att spara', 'Lämna')
}

export function CmsConfirmationProvider({ children }) {
  const current = useRef(null)
  const [dialog, setDialog] = useState(null)
  const confirm = useCallback((message, title = 'Bekräfta borttagning', action = 'Ta bort') => {
    if (current.current) return Promise.resolve(false)
    return new Promise(resolve => {
      const request = { message, title, action, resolve, opener: document.activeElement }
      current.current = request
      setDialog(request)
    })
  }, [])
  useEffect(() => () => current.current?.resolve(false), [])
  function answer(accepted) {
    const request = current.current
    if (!request) return
    current.current = null
    setDialog(null)
    request.resolve(accepted)
  }
  const destructive = dialog?.action === 'Ta bort'
  const Icon = destructive ? Trash2 : CircleAlert
  return <Confirmation.Provider value={confirm}>
    {children}
    {dialog && <CmsDialog className="cms-admin cms-confirmation-dialog" titleId="cms-confirmation-title"
      descriptionId="cms-confirmation-description" opener={dialog.opener} onClose={() => answer(false)}>
      <div className="cms-confirmation-body">
        <span className="cms-confirmation-icon" data-destructive={destructive || undefined} aria-hidden="true">
          <Icon size={20} />
        </span>
        <div>
          <h2 id="cms-confirmation-title">{dialog.title}</h2>
          <p id="cms-confirmation-description">{dialog.message}</p>
        </div>
      </div>
      <div className="cms-confirmation-actions">
        <button type="button" className="btn-secondary" autoFocus onClick={() => answer(false)}>Avbryt</button>
        <button type="button" className="btn-primary" data-destructive={destructive || undefined}
          onClick={() => answer(true)}>{dialog.action}</button>
      </div>
    </CmsDialog>}
  </Confirmation.Provider>
}
