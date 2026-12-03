import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import { Wine, Utensils, Clock3, Contact, Newspaper, CalendarDays, LogOut, ChevronDown, ArrowUpRight, CircleCheck, X } from 'lucide-react'
import FoodMenuManager from '../../src/components/admin/FoodMenuManager'
import HoursManager from '../../src/components/admin/HoursManager'
import ContactManager from './ContactManager'
import CmsHistoryDialog from '../../src/components/admin/CmsHistoryDialog'
import { confirmDiscardChanges } from '../../src/hooks/useCmsUnsavedChanges'
import BottleManager from '../../src/components/admin/BottleManager'
import { localCmsRequest } from '../../src/utils/localCmsData'

const NewsManager = lazy(() => import('../../src/components/admin/NewsManager'))
const TastingManager = lazy(() => import('../../src/components/admin/TastingManager'))
const sections = {
  bottles: { label: 'Dryckeslista', Icon: Wine, publicUrl: '/dryck' },
  menu: { label: 'Matmeny', Icon: Utensils, publicUrl: '/meny' },
  hours: { label: 'Öppettider', Icon: Clock3, publicUrl: '/#findus' },
  contact: { label: 'Kontaktuppgifter', Icon: Contact, publicUrl: '/#findus' },
  news: { label: 'Aktuellt', Icon: Newspaper, publicUrl: '/aktuellt' },
  tastings: { label: 'Provningar', Icon: CalendarDays, publicUrl: '/dryckesprovningar' },
}
export default function LocalCms({ page = 'bottles', hosted = false, testMode = false }) {
  const [session, setSession] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [status, setStatus] = useState(null)
  const [checkingStatus, setCheckingStatus] = useState(true)
  const [statusUnavailable, setStatusUnavailable] = useState(false)
  const statusRequest = useRef(0)
  const refreshTimer = useRef(null)
  const [publicationConfirmed, setPublicationConfirmed] = useState(false)
  const [publicationError, setPublicationError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [version, setVersion] = useState(0)
  const [history, setHistory] = useState(null)
  const [restoreStatus, setRestoreStatus] = useState('')
  const [deleted, setDeleted] = useState(null)
  const [restoringId, setRestoringId] = useState(null)
  const [deletingContent, setDeletingContent] = useState(false)
  const [savingContent, setSavingContent] = useState(false)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const navToggle = useRef(null)
  const historyTrigger = useRef(null)
  const deletedDialog = useRef(null)
  const deletedTrigger = useRef(null)
  const refresh = useCallback(async () => {
    clearTimeout(refreshTimer.current)
    const request = ++statusRequest.current
    setCheckingStatus(true)
    try {
      const current = await localCmsRequest('/publication')
      if (typeof current?.pending !== 'boolean') throw new Error('Ogiltig publiceringsstatus.')
      if (request !== statusRequest.current) return
      setStatus(current)
      setStatusUnavailable(false)
      if (current.running || current.lastError || (current.requestedCommit && current.requestedCommit === current.publishedCommit)) {
        setPublicationError('')
      }
    } catch {
      if (request === statusRequest.current) setStatusUnavailable(true)
    } finally {
      if (request === statusRequest.current) setCheckingStatus(false)
    }
  }, [])
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 900px)')
    let lastFocused = document.activeElement
    const onFocus = event => { if (event.target !== document.body) lastFocused = event.target }
    const onBreakpoint = () => {
      const focused = document.activeElement === document.body ? lastFocused : document.activeElement
      setNavOpen(false)
      if (mobile.matches && focused?.closest('#cms-sidebar-panel')) navToggle.current?.focus()
      else if (!mobile.matches && focused === navToggle.current) document.querySelector('#cms-sidebar-panel a')?.focus()
    }
    document.addEventListener('focusin', onFocus)
    mobile.addEventListener('change', onBreakpoint)
    return () => {
      document.removeEventListener('focusin', onFocus)
      mobile.removeEventListener('change', onBreakpoint)
    }
  }, [])
  useEffect(() => {
    localCmsRequest('/session')
      .then(() => { setSession(true); void refresh() })
      .catch(() => {})
      .finally(() => setCheckingSession(false))
  }, [refresh])
  const refreshAfterSave = useCallback(() => {
    ++statusRequest.current
    clearTimeout(refreshTimer.current)
    setCheckingStatus(true)
    refreshTimer.current = setTimeout(refresh, 200)
  }, [refresh])

  useEffect(() => () => clearTimeout(refreshTimer.current), [])

  useEffect(() => {
    if (!session) return
    const onVisible = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [session, refresh])

  useEffect(() => {
    if (!hosted || !session || !status?.running || publishing || checkingStatus) return
    const timer = setTimeout(() => { if (!document.hidden) void refresh() }, 5000)
    return () => clearTimeout(timer)
  }, [hosted, session, status?.running, publishing, checkingStatus, refresh])

  useEffect(() => {
    if (!session || !window.visualViewport) return
    const viewport = window.visualViewport
    function update() {
      const field = document.activeElement?.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]')
      setKeyboardOpen(field && Math.abs(viewport.scale - 1) < 0.05 && window.innerHeight - viewport.height > 100)
    }
    viewport.addEventListener('resize', update)
    document.addEventListener('focusin', update)
    return () => {
      viewport.removeEventListener('resize', update)
      document.removeEventListener('focusin', update)
    }
  }, [session])
  const deletedDialogOpen = deleted !== null
  useEffect(() => {
    if (!deletedDialogOpen) return
    const modal = deletedDialog.current
    const opener = deletedTrigger.current
    modal.showModal()
    return () => { modal.close(); opener?.focus() }
  }, [deletedDialogOpen])
  async function open() {
    setError(''); setBusy(true)
    try { await localCmsRequest('/session', { method: 'POST', body: {} }); setSession(true); void refresh() }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function publish() {
    if (busy || savingContent || deletingContent || publishing) return
    setPublicationError(''); setPublishing(true)
    setPublicationConfirmed(false)
    const previousRequest = statusRequest.current
    try {
      const result = await localCmsRequest('/publish', { method: 'POST', body: {} })
      const refreshStarted = previousRequest !== statusRequest.current
      ++statusRequest.current
      if (!hosted && result.publishedCommit === result.savedCommit) setPublicationConfirmed(true)
      setStatus(result)
      setCheckingStatus(false)
      setStatusUnavailable(false)
      if (refreshStarted) void refresh()
    } catch {
      setPublicationError(hosted
        ? 'Det gick inte att bekräfta att publiceringen startade.'
        : 'Publiceringen misslyckades. Dina sparade ändringar finns kvar.')
      await refresh()
    } finally { setPublishing(false) }
  }
  async function showHistory(item, opener) {
    if (deletingContent) return
    historyTrigger.current = opener
    setError('')
    try { setHistory({ item, entries: await localCmsRequest(`/items/${item.id}/history`) }) }
    catch (err) { setError(err.message) }
  }
  async function showDocumentHistory(event) {
    historyTrigger.current = event.currentTarget
    setError('')
    try {
      const entries = await localCmsRequest(`/content/${page}/history`)
      setHistory({ document: page, item: { namn: sections[page].label }, entries })
    } catch (err) { setError(err.message) }
  }
  async function showDeleted() {
    setError('')
    try { setDeleted(await localCmsRequest('/items/deleted')) }
    catch (err) { setError(err.message) }
  }
  async function restoreDeleted(item) {
    if (busy || !confirmDiscardChanges(hasUnsavedChanges)) return
    setError('')
    setRestoringId(item.id)
    setBusy(true)
    try {
      await localCmsRequest(`/items/${item.id}/restore`, { method: 'POST', body: { commit: item.restoreCommit, revision: null } })
      setDeleted(previous => previous?.filter(bottle => bottle.id !== item.id))
      setVersion(value => value + 1)
      refreshAfterSave()
    } catch (err) {
      setError(err.message)
    } finally {
      setRestoringId(null)
      setBusy(false)
    }
  }
  async function restore(commit, revision) {
    if (busy || !confirmDiscardChanges(hasUnsavedChanges)) return
    setRestoreStatus('')
    setBusy(true)
    try {
      const path = history.document ? `/content/${history.document}/restore` : `/items/${history.item.id}/restore`
      await localCmsRequest(path, { method: 'POST', body: { commit, revision } })
      setHistory(null)
      setVersion(value => value + 1)
      setRestoreStatus('Versionen har återställts. Publicera ändringen separat.')
      refreshAfterSave()
    } catch (err) {
      return err.message
    } finally {
      setBusy(false)
    }
  }
  if (!session) return <main className="admin-login-wrapper cms-admin">
    <div className="login-box">
      <h1>{hosted ? 'Innehållsredigering – beta' : 'Lokal innehållsredigering'}</h1>
      {checkingSession ? <p role="status">Kontrollerar redigeringssessionen…</p> : <>
        <p>{hosted ? 'Redigera och publicera i den skyddade testmiljön.' : 'Redigera och publicera på den här datorn. Ingen databas eller produktionsmiljö används.'}</p>
        <p>{hosted ? 'Sparade ändringar publiceras först när du väljer Publicera.' : 'Detta är ett lokalt testläge, inte en inloggning för extern åtkomst.'}</p>
        <button className="btn-gold" onClick={open} disabled={busy}>{hosted ? 'Öppna redigering' : 'Öppna lokal redigering'}</button>
        {error && <p role="alert">{error}</p>}
      </>}
    </div>
  </main>
  const writeInProgress = savingContent || deletingContent || busy
  const publicationInProgress = publishing || status?.running
  const publicationProblem = statusUnavailable ? 'Publiceringsstatus kunde inte hämtas.' : status?.lastError || publicationError
  const latestRequestIsLive = !!status?.requestedCommit && status.requestedCommit === status.publishedCommit
  const publicationTone = publicationProblem ? 'error'
    : status?.pending ? 'pending' : status && !publicationInProgress ? 'published' : 'working'
  let publicationMessage
  if (publicationProblem) publicationMessage = publicationProblem
  else if (publicationInProgress) publicationMessage = 'Publicerar ändringar…'
  else if (!status || (checkingStatus && !status.pending)) publicationMessage = 'Kontrollerar publiceringsstatus…'
  else if (status.pending) {
    const count = status.pendingCount
    publicationMessage = count === 1 ? '1 opublicerad ändring'
      : count > 1 ? count + ' opublicerade ändringar' : 'Opublicerade ändringar'
  } else publicationMessage = hosted ? 'Alla sparade ändringar är publicerade.' : 'Alla sparade ändringar är publicerade lokalt.'

  let supportingMessage
  let showPublicationCheck = false
  if (writeInProgress) supportingMessage = 'Sparar ändringar…'
  else if (hasUnsavedChanges) supportingMessage = 'Osparade ändringar i den här vyn.'
  else if (publicationInProgress && !publicationProblem) supportingMessage = status?.changesAfterRequest
    ? 'Nyare sparade ändringar väntar.' : 'Du kan fortsätta arbeta under tiden.'
  else if (status && !publicationProblem && !checkingStatus) {
    supportingMessage = 'Alla ändringar är sparade'
    showPublicationCheck = true
  }

  const publishLabel = hosted ? 'Publicera ändringar' : 'Publicera lokalt'
  const actionLabel = statusUnavailable ? 'Kontrollera status'
    : publicationInProgress ? 'Publicerar…' : publicationProblem && status?.pending ? 'Försök igen' : publishLabel

  const pageActions = <div className="cms-context-actions">
    <a className="cms-public-link" href={(hosted ? '' : 'http://127.0.0.1:4322') + sections[page].publicUrl} target="_blank" rel="noreferrer">
      {page === 'bottles' ? 'Visa katalogen' : 'Visa publicerad sida'} <ArrowUpRight size={14} aria-hidden="true" />
    </a>
    {page === 'bottles'
      ? <button type="button" className="cms-context-button" ref={deletedTrigger}
          onClick={showDeleted} disabled={busy || savingContent || deletingContent}>Borttagna flaskor</button>
      : <button type="button" className="cms-context-button"
          onClick={showDocumentHistory} disabled={busy || savingContent || deletingContent}>Historik</button>}
  </div>

  return <div className="admin-layout cms-admin" data-keyboard-open={keyboardOpen || undefined}>
    <aside className="admin-sidebar" onKeyDown={event => {
      if (event.key === 'Escape' && navOpen) {
        setNavOpen(false)
        navToggle.current?.focus()
      }
    }}>
      <div className="sidebar-header cms-sidebar-header">
        <div className="sidebar-brand">August Bistro</div>
        <button type="button" className="cms-nav-toggle" ref={navToggle}
          aria-expanded={navOpen} aria-controls="cms-sidebar-panel"
          aria-label={navOpen ? 'Stäng administrationsmeny' : 'Öppna administrationsmeny'}
          onClick={() => setNavOpen(value => !value)}>
          {sections[page].label} <ChevronDown size={18} aria-hidden="true" />
        </button>
      </div>
      <div id="cms-sidebar-panel" className={`sidebar-panel${navOpen ? ' is-open' : ''}`}>
      <nav className="sidebar-nav" aria-label="Administration">
        {Object.entries(sections).map(([key, { label, Icon }]) => (
          <a key={key} className={`nav-item${page === key ? ' active' : ''}`} href={`/ab-admin-portal/${key}`}
            aria-current={page === key ? 'page' : undefined}>
            <Icon size={18} aria-hidden="true" /> {label}
          </a>
        ))}
      </nav>
      <div className="sidebar-footer"><button className="logout-btn-full" onClick={async () => {
        if (!confirmDiscardChanges(hasUnsavedChanges)) return
        try { await localCmsRequest('/session', { method: 'DELETE' }); setSession(false); setNavOpen(false); setStatus(null); setPublicationError('') }
        catch (err) { if (err.status === 401) setSession(false); else setError(err.message) }
      }}><LogOut size={16} /> {hosted ? 'Stäng redigering' : 'Stäng lokal session'}</button></div>
      </div>
    </aside>
    <main className="admin-content-area">
      <div className="cms-workspace-scroll">
        {testMode && <p className="cms-content-feedback">Testläge · Du redigerar en separat testkopia.</p>}
        {error && !history && !deleted && <p role="alert">{error}</p>}
        <p className="cms-content-feedback" role="status">{restoreStatus}</p>
        {page === 'bottles' && <BottleManager key={version} workspace pageActions={pageActions}
          onSaved={refreshAfterSave} onSavingChange={setSavingContent} onHistory={showHistory} onDeletingChange={setDeletingContent} onDirtyChange={setHasUnsavedChanges} />}
        {page === 'menu' && <FoodMenuManager key={version} pageActions={pageActions} onSaved={refreshAfterSave} onSavingChange={setSavingContent}
          onDeletingChange={setDeletingContent} onDirtyChange={setHasUnsavedChanges} />}
        {page === 'hours' && <HoursManager key={version} pageActions={pageActions} onSaved={refreshAfterSave} onSavingChange={setSavingContent} onDirtyChange={setHasUnsavedChanges} />}
        {page === 'contact' && <ContactManager key={version} pageActions={pageActions} onSaved={refreshAfterSave} onSavingChange={setSavingContent} onDirtyChange={setHasUnsavedChanges} />}
        <Suspense fallback={<p role="status">Laddar redigeraren…</p>}>
          {page === 'news' && <NewsManager key={version} pageActions={pageActions} onSaved={refreshAfterSave} onSavingChange={setSavingContent}
            onDeletingChange={setDeletingContent} onDirtyChange={setHasUnsavedChanges} />}
          {page === 'tastings' && <TastingManager key={version} pageActions={pageActions} onSaved={refreshAfterSave} onSavingChange={setSavingContent}
            onDeletingChange={setDeletingContent} onDirtyChange={setHasUnsavedChanges} />}
        </Suspense>
        {history && <CmsHistoryDialog history={history} opener={historyTrigger.current} busy={busy}
          onClose={() => setHistory(null)} onRestore={restore} />}
        {deleted && <dialog ref={deletedDialog} className="bottle-editor-dialog deleted-bottles-dialog"
          onCancel={event => { event.preventDefault(); if (!busy) setDeleted(null) }}
          aria-labelledby="deleted-title" aria-describedby="deleted-description">
          <div className="manager-card deleted-bottles-panel">
            <div className="deleted-bottles-header">
              <div>
                <h2 id="deleted-title">Borttagna flaskor</h2>
                <p id="deleted-description">Återställ en flaska till dryckeslistan i dashboarden. Publicera sedan ändringen.</p>
              </div>
              <button type="button" className="btn-icon deleted-bottles-close" aria-label="Stäng borttagna flaskor"
                disabled={busy} onClick={() => setDeleted(null)}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {error && <p className="deleted-bottles-message" role="alert">{error}</p>}
            {deleted.length === 0 ? <p className="deleted-bottles-message">Inga borttagna flaskor.</p> :
              <ul className="deleted-bottles-list" role="list">
                {deleted.map(item => <li key={item.id}>
                  <div>
                    <p className="deleted-bottle-name">{item.name}</p>
                    <p className="deleted-bottle-meta">
                      {item.category === 'rum' ? 'Rom' : 'Whiskey'} · <time dateTime={item.deletedAt}>{new Date(item.deletedAt).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Stockholm' })}</time>
                    </p>
                  </div>
                  <button type="button" className="btn-secondary deleted-bottle-restore" disabled={busy}
                    aria-busy={restoringId === item.id} onClick={() => restoreDeleted(item)}>
                    {restoringId === item.id ? 'Återställer…' : 'Återställ flaska'}
                  </button>
                </li>)}
              </ul>}
          </div>
        </dialog>}
      </div>
      <footer className="cms-publication-bar" aria-label="Publicering">
        <p className="cms-publication-announcement" role="status">
          {!publicationProblem && (latestRequestIsLive || publicationConfirmed) &&
            (status?.pending ? 'Hemsidan är uppdaterad. Nyare sparade ändringar väntar på publicering.' : 'Hemsidan är uppdaterad.')}
        </p>
        <div className="cms-publication-details" id="cms-publication-details">
          <p id="cms-publication-state" role="status" className="cms-publication-state" data-state={publicationTone}>{publicationMessage}</p>
          <p role="status" className="cms-publication-note">
            {showPublicationCheck ? <span className="cms-publication-confirmed">
              <CircleCheck size={16} aria-hidden="true" /> {supportingMessage}
            </span> : supportingMessage}
          </p>
        </div>
        <button type="button" className="btn-primary cms-publish-button"
          onClick={statusUnavailable ? refresh : publish} aria-describedby="cms-publication-details"
          disabled={writeInProgress || (statusUnavailable ? checkingStatus : publicationInProgress || !status?.pending)}>
          {actionLabel}
        </button>
      </footer>
    </main>
  </div>
}
