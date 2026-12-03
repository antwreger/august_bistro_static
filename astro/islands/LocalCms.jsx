import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import { Wine, Utensils, Clock3, Contact, Newspaper, CalendarDays, LogOut, ChevronDown, ArrowUpRight, X } from 'lucide-react'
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
  const requestedCommit = useRef(null)
  const [publicationConfirmed, setPublicationConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [version, setVersion] = useState(0)
  const [history, setHistory] = useState(null)
  const [restoreStatus, setRestoreStatus] = useState('')
  const [deleted, setDeleted] = useState(null)
  const [restoringId, setRestoringId] = useState(null)
  const [deletingContent, setDeletingContent] = useState(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const navToggle = useRef(null)
  const historyTrigger = useRef(null)
  const deletedDialog = useRef(null)
  const deletedTrigger = useRef(null)
  const refresh = useCallback(async () => {
    const request = ++statusRequest.current
    setCheckingStatus(true)
    setStatusUnavailable(false)
    try {
      const current = await localCmsRequest('/publication')
      if (typeof current?.pending !== 'boolean') throw new Error('Ogiltig publiceringsstatus.')
      if (request !== statusRequest.current) return
      setStatus(current)
      if (requestedCommit.current && current.publishedCommit === requestedCommit.current) {
        requestedCommit.current = null
        setPublicationConfirmed(true)
      } else if (current.lastError) {
        requestedCommit.current = null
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
  useEffect(() => {
    if (!hosted || !session || !status?.running || publishing || checkingStatus) return
    const timer = setTimeout(refresh, 5000)
    return () => clearTimeout(timer)
  }, [hosted, session, status?.running, publishing, checkingStatus, refresh])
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
    try { await localCmsRequest('/session', { method: 'POST', body: {} }); setSession(true); await refresh() }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function publish() {
    if (busy || deletingContent) return
    setError(''); setRestoreStatus(''); setBusy(true); setPublishing(true)
    setPublicationConfirmed(false)
    requestedCommit.current = null
    try {
      const result = await localCmsRequest('/publish', { method: 'POST', body: {} })
      ++statusRequest.current
      if (result.running) requestedCommit.current = result.savedCommit
      else if (result.publishedCommit && result.publishedCommit === result.savedCommit && !result.lastError) {
        setPublicationConfirmed(true)
      }
      setStatus(result)
      setCheckingStatus(false)
      setStatusUnavailable(false)
    } catch (err) {
      setError(err.message)
      await refresh()
    }
    finally { setBusy(false); setPublishing(false) }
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
      void refresh()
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
      await refresh()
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
  const statusVerified = !!status && !checkingStatus && !statusUnavailable
  const publicationWorking = publishing || deletingContent || restoringId !== null || checkingStatus || status?.running
  let publicationTone = 'working'
  if (statusUnavailable || (statusVerified && status.lastError)) publicationTone = 'error'
  else if (statusVerified && !publicationWorking) publicationTone = status.pending ? 'pending' : 'published'
  let publicationMessage
  if (publishing) publicationMessage = 'Startar publicering…'
  else if (deletingContent || restoringId !== null) publicationMessage = 'Sparar ändringen…'
  else if (statusUnavailable) publicationMessage = 'Publiceringsstatus kunde inte hämtas.'
  else if (checkingStatus || !status) publicationMessage = 'Kontrollerar publiceringsstatus…'
  else if (status.running) publicationMessage = 'Byggning och publicering pågår…'
  else if (status.pending) publicationMessage = hosted ? 'Sparade ändringar väntar på publicering.' : 'Sparade ändringar väntar på lokal publicering.'
  else publicationMessage = hosted ? 'Alla sparade ändringar är publicerade.' : 'Alla sparade ändringar är publicerade lokalt.'

  const pageActions = <div className="cms-context-actions">
    <a className="cms-public-link" href={(hosted ? '' : 'http://127.0.0.1:4322') + sections[page].publicUrl} target="_blank" rel="noreferrer">
      {page === 'bottles' ? 'Visa katalogen' : 'Visa publicerad sida'} <ArrowUpRight size={14} aria-hidden="true" />
    </a>
    {page === 'bottles'
      ? <button type="button" className="cms-context-button" ref={deletedTrigger}
          onClick={showDeleted} disabled={busy || deletingContent}>Borttagna flaskor</button>
      : <button type="button" className="cms-context-button"
          onClick={showDocumentHistory} disabled={busy || deletingContent}>Historik</button>}
  </div>

  return <div className="admin-layout cms-admin">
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
        try { await localCmsRequest('/session', { method: 'DELETE' }); setSession(false); setNavOpen(false) }
        catch (err) { if (err.status === 401) setSession(false); else setError(err.message) }
      }}><LogOut size={16} /> {hosted ? 'Stäng redigering' : 'Stäng lokal session'}</button></div>
      </div>
    </aside>
    <main className="admin-content-area">
      {testMode && <p className="cms-content-feedback">Testläge · Du redigerar en separat testkopia.</p>}
      <div className="cms-publication-bar">
        <p id="cms-publication-state" role="status" className="cms-publication-state" data-state={publicationTone}>
          {publicationMessage}
          {hasUnsavedChanges && <span className="cms-unsaved-note">Osparade ändringar i den här vyn.</span>}
        </p>
        <button type="button" className="btn-secondary cms-publish-button" onClick={publish}
          aria-describedby="cms-publication-state"
          disabled={busy || deletingContent || !statusVerified || status.running || !status.pending}>
          {publishing || status?.running ? 'Bygger…' : hosted ? 'Publicera' : 'Publicera lokalt'}
        </button>
        {statusUnavailable && <button type="button" className="btn-secondary" onClick={refresh}
          disabled={busy || deletingContent}>Kontrollera status igen</button>}
        {statusVerified && status.lastError && <p role="alert" className="cms-publication-message">{status.lastError}</p>}
        <p role="status" className="cms-publication-message">
          {publicationConfirmed && statusVerified && !status.pending && 'Publiceringen är klar. Den publicerade sidan har uppdaterats.'}
        </p>
      </div>
      {error && !history && !deleted && <p role="alert">{error}</p>}
      <p className="cms-content-feedback" role="status">{restoreStatus}</p>
      {page === 'bottles' && <BottleManager key={version} workspace pageActions={pageActions}
        onSaved={refresh} onHistory={showHistory} onDeletingChange={setDeletingContent} onDirtyChange={setHasUnsavedChanges} />}
      {page === 'menu' && <FoodMenuManager key={version} pageActions={pageActions} onSaved={refresh}
        onDeletingChange={setDeletingContent} onDirtyChange={setHasUnsavedChanges} />}
      {page === 'hours' && <HoursManager key={version} pageActions={pageActions} onSaved={refresh} onDirtyChange={setHasUnsavedChanges} />}
      {page === 'contact' && <ContactManager key={version} pageActions={pageActions} onSaved={refresh} onDirtyChange={setHasUnsavedChanges} />}
      <Suspense fallback={<p role="status">Laddar redigeraren…</p>}>
        {page === 'news' && <NewsManager key={version} pageActions={pageActions} onSaved={refresh}
          onDeletingChange={setDeletingContent} onDirtyChange={setHasUnsavedChanges} />}
        {page === 'tastings' && <TastingManager key={version} pageActions={pageActions} onSaved={refresh}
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
    </main>
  </div>
}
