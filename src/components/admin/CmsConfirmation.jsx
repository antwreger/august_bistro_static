import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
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
  return <Confirmation.Provider value={confirm}>
    {children}
    {dialog && <CmsDialog titleId="cms-confirmation-title" opener={dialog.opener} onClose={() => answer(false)}>
      <div className="manager-card modal-content cms-history-panel">
        <h2 id="cms-confirmation-title">{dialog.title}</h2>
        <p>{dialog.message}</p>
        <div className="cms-form-actions">
          <button type="button" className="btn-secondary" autoFocus onClick={() => answer(false)}>Avbryt</button>
          <button type="button" className="btn-primary" onClick={() => answer(true)}>{dialog.action}</button>
        </div>
      </div>
    </CmsDialog>}
  </Confirmation.Provider>
}
