import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import { Wine, Utensils, Clock3, Contact, Newspaper, CalendarDays, LogOut, ChevronDown, ArrowUpRight, X } from 'lucide-react'
import FoodMenuManager from '../../src/components/admin/FoodMenuManager'
import HoursManager from '../../src/components/admin/HoursManager'
import ContactManager from './ContactManager'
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
export default function LocalCms({ page = 'bottles', hosted = false }) {
  const [session, setSession] = useState(false)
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
  const [deleted, setDeleted] = useState(null)
  const [restoringId, setRestoringId] = useState(null)
  const [deletingContent, setDeletingContent] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const navToggle = useRef(null)
  const dialog = useRef(null)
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
    localCmsRequest('/session').then(() => { setSession(true); refresh() }).catch(() => {})
  }, [refresh])
  useEffect(() => {
    if (!hosted || !session || !status?.running || publishing || checkingStatus) return
    const timer = setTimeout(refresh, 5000)
    return () => clearTimeout(timer)
  }, [hosted, session, status?.running, publishing, checkingStatus, refresh])
  useEffect(() => { if (history) dialog.current?.showModal() }, [history])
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
    setError(''); setBusy(true); setPublishing(true)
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
  async function showHistory(item) {
    if (deletingContent) return
    setError('')
    try { setHistory({ item, entries: await localCmsRequest(`/items/${item.id}/history`) }) }
    catch (err) { setError(err.message) }
  }
  async function showDocumentHistory() {
    setError('')
    try {
      const [current, entries] = await Promise.all([localCmsRequest(`/content/${page}`), localCmsRequest(`/content/${page}/history`)])
      setHistory({ document: page, item: { namn: sections[page].label, revision: current.revision }, entries })
    } catch (err) { setError(err.message) }
  }
  async function showDeleted() {
    setError('')
    try { setDeleted(await localCmsRequest('/items/deleted')) }
    catch (err) { setError(err.message) }
  }
  async function restoreDeleted(item) {
    if (busy) return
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
  async function restore(commit) {
    setError(''); setBusy(true)
    try {
      await localCmsRequest(history.document ? `/content/${history.document}/restore` : `/items/${history.item.id}/restore`, { method: 'POST', body: { commit, revision: history.item.revision } })
      setHistory(null); setVersion(value => value + 1); await refresh()
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  if (!session) return <main className="admin-login-wrapper cms-admin">
    <div className="login-box">
      <h1>{hosted ? 'Innehållsredigering – beta' : 'Lokal innehållsredigering'}</h1>
      <p>{hosted ? 'Redigera och publicera i den skyddade testmiljön.' : 'Redigera och publicera på den här datorn. Ingen databas eller produktionsmiljö används.'}</p>
      <p>{hosted ? 'Sparade ändringar publiceras först när du väljer Publicera.' : 'Detta är ett lokalt testläge, inte en inloggning för extern åtkomst.'}</p>
      <button className="btn-gold" onClick={open} disabled={busy}>{hosted ? 'Öppna redigering' : 'Öppna lokal redigering'}</button>
      {error && <p role="alert">{error}</p>}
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
        try { await localCmsRequest('/session', { method: 'DELETE' }); setSession(false); setNavOpen(false) }
        catch (err) { if (err.status === 401) setSession(false); else setError(err.message) }
      }}><LogOut size={16} /> {hosted ? 'Stäng redigering' : 'Stäng lokal session'}</button></div>
      </div>
    </aside>
    <main className="admin-content-area">
      <div className="admin-page-header cms-publication-bar">
        <div className="cms-publication-details">
          <p role="status" className="cms-publication-state"
            data-state={publicationTone}>
            {publicationMessage}
          </p>
          {statusUnavailable && <button type="button" className="btn-secondary" onClick={refresh} disabled={busy || deletingContent}>Kontrollera status igen</button>}
          {statusVerified && status.lastError && <p role="alert">{status.lastError}</p>}
        </div>
        <div className="cms-publication-actions">
          <a className="cms-public-link" href={sections[page].publicUrl} target="_blank" rel="noreferrer">
            {page === 'bottles' ? 'Visa katalogen' : 'Visa publicerad sida'} <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          {page === 'bottles' ? <button className="btn-secondary" ref={deletedTrigger} onClick={showDeleted} disabled={busy || deletingContent}>Borttagna flaskor</button> : <button className="btn-secondary" onClick={showDocumentHistory} disabled={busy || deletingContent}>Historik</button>}
          <button className="btn-primary" onClick={publish} disabled={busy || deletingContent || !statusVerified || status.running || !status.pending}>{publishing || status?.running ? 'Bygger…' : hosted ? 'Publicera' : 'Publicera lokalt'}</button>
        </div>
      </div>
      <div className={publicationConfirmed ? 'cms-publication-notice manager-card' : undefined}>
        <p role="status">{publicationConfirmed && 'Publiceringen är klar. Den publicerade sidan har uppdaterats.'}</p>
        {publicationConfirmed && <button type="button" className="btn-secondary" onClick={() => setPublicationConfirmed(false)}>Stäng</button>}
      </div>
      {error && !history && !deleted && <p role="alert">{error}</p>}
      {page === 'bottles' && <BottleManager key={version} onSaved={refresh} onHistory={showHistory} onDeletingChange={setDeletingContent} />}
      {page === 'menu' && <FoodMenuManager key={version} onSaved={refresh} onDeletingChange={setDeletingContent} />}
      {page === 'hours' && <HoursManager key={version} onSaved={refresh} />}
      {page === 'contact' && <ContactManager key={version} onSaved={refresh} />}
      <Suspense fallback={<p role="status">Laddar redigeraren…</p>}>
        {page === 'news' && <NewsManager key={version} onSaved={refresh} onDeletingChange={setDeletingContent} />}
        {page === 'tastings' && <TastingManager key={version} onSaved={refresh} onDeletingChange={setDeletingContent} />}
      </Suspense>
      {history && <dialog ref={dialog} className="bottle-editor-dialog" onCancel={event => { if (busy) event.preventDefault(); else setHistory(null) }} aria-labelledby="history-title">
        <div className="manager-card modal-content">
          <h2 id="history-title">Historik – {history.item.namn}</h2>
          {error && <p role="alert">{error}</p>}
          <p>{hosted ? 'De senaste 20 versionerna visas. Återställning sparas som en ny version och publiceras separat.' : 'Återställning sparas som en ny lokal version och publiceras separat.'}</p>
          <ul className="cms-history-list" role="list">{history.entries.map(entry => <li key={entry.commit}>
            <time dateTime={entry.date}>{new Date(entry.date).toLocaleString('sv-SE')}</time>{' '}
            {entry.restorable ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => restore(entry.commit)}>Återställ denna version</button> : <span>Flaskan togs bort</span>}
          </li>)}</ul>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setHistory(null)}>Stäng historik</button>
        </div>
      </dialog>}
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
