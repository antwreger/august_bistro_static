import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Wine, Utensils, Clock3, Contact, Newspaper, CalendarDays, LogOut, Menu, Ellipsis, ArrowUpRight, CircleCheck, X } from 'lucide-react'
import FoodMenuManager from '../../src/components/admin/FoodMenuManager'
import HoursManager from '../../src/components/admin/HoursManager'
import ContactManager from './ContactManager'
import NewsManager from '../../src/components/admin/NewsManager'
import TastingManager from '../../src/components/admin/TastingManager'
import CmsHistoryDialog from '../../src/components/admin/CmsHistoryDialog'
import { CmsConfirmationProvider, useCmsConfirm, useCmsDiscard } from '../../src/components/admin/CmsConfirmation'
import CmsOperationRecovery from '../../src/components/admin/CmsOperationRecovery'
import useCmsOperations from '../../src/hooks/useCmsOperations'
import { getCmsOperations } from '../../src/utils/cmsOperations'
import { createCmsReadOrder } from '../../src/utils/cmsReadOrder'
import { readCmsBottle } from '../../src/utils/dataProvider'
import BottleManager from '../../src/components/admin/BottleManager'
import { CmsWriteLock } from '../../src/components/admin/cmsWriteLock'
import { registerLossConfirmation, clearCmsSession, cmsPublicationLockEvent, cmsSessionExpiredEvent, localCmsRequest } from '../../src/utils/localCmsData'

const sections = {
  bottles: { label: 'Flaskor', Icon: Wine, publicUrl: '/dryck' },
  menu: { label: 'Matmeny', Icon: Utensils, publicUrl: '/meny' },
  hours: { label: 'Öppettider', Icon: Clock3, publicUrl: '/#findus' },
  contact: { label: 'Kontaktuppgifter', Icon: Contact, publicUrl: '/#findus' },
  news: { label: 'Aktuellt', Icon: Newspaper, publicUrl: '/aktuellt' },
  tastings: { label: 'Provningar', Icon: CalendarDays, publicUrl: '/dryckesprovningar' },
}
const navGroups = [['Sortiment', ['bottles']], ['Restaurang', ['menu', 'hours', 'contact']], ['Redaktionellt', ['news', 'tastings']]]
const managers = { bottles: BottleManager, menu: FoodMenuManager, hours: HoursManager, contact: ContactManager, news: NewsManager, tastings: TastingManager }

export default function LocalCms(props) {
  return <CmsConfirmationProvider><CmsWorkspace {...props} /></CmsConfirmationProvider>
}

const publicationChannelName = 'august-cms-publication'
const operationLabels = Object.fromEntries(Object.entries(sections).map(([key, { label }]) => [key, label]))

function CmsWorkspace({ page: initialPage = 'bottles', hosted = false, direct = false }) {
  const confirmDiscardChanges = useCmsDiscard()
  const confirm = useCmsConfirm()
  useEffect(() => direct ? registerLossConfirmation(confirm) : undefined, [direct, confirm])
  const allOperations = useCmsOperations()
  const operations = hosted ? allOperations : []
  const reads = useMemo(createCmsReadOrder, [])
  const [bottleUpdates, setBottleUpdates] = useState({})
  const [restoring, setRestoring] = useState({})
  const restoreLocks = useRef(new Set())
  const sectionStateRef = useRef({})
  const [page, setPage] = useState(initialPage)
  const activePage = useRef(initialPage)
  const [visited, setVisited] = useState({ [initialPage]: true })
  const scrollPositions = useRef({})
  const [sectionReloads, setSectionReloads] = useState({})
  const revalidated = useRef({})
  const [sectionStates, setSectionStates] = useState({})
  sectionStateRef.current = sectionStates
  const sectionCallbacks = useMemo(() => Object.fromEntries(Object.keys(sections).map(key => {
    const report = field => value => setSectionStates(previous => {
      if (previous[key]?.[field] === value) return previous
      return { ...previous, [key]: { ...previous[key], [field]: value } }
    })
    return [key, { onDirtyChange: report('dirty'), onSavingChange: report('saving'), onDeletingChange: report('deleting'), onReadRevision: report('revision') }]
  })), [])
  const hasUnsavedChanges = Object.values(sectionStates).some(state => state.dirty)
  const savingContent = Object.values(sectionStates).some(state => state.saving)
  const deletingContent = Object.values(sectionStates).some(state => state.deleting)
  const [session, setSession] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [status, setStatus] = useState(null)
  const [changes, setChanges] = useState(null)
  const [checkingStatus, setCheckingStatus] = useState(true)
  const [statusUnavailable, setStatusUnavailable] = useState(false)
  const [statusDirty, setStatusDirty] = useState(false)
  const statusRequest = useRef(0)
  const refreshTimer = useRef(null)
  const publicationChannel = useRef(null)
  const publicationAttempt = useRef(false)
  const peerStarting = useRef(false)
  const refreshAbort = useRef(null)
  const [publicationError, setPublicationError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [versions, setVersions] = useState({})
  const [history, setHistory] = useState(null)
  const [restoreStatus, setRestoreStatus] = useState('')
  const [deleted, setDeleted] = useState(null)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const navToggle = useRef(null)
  const workspace = useRef(null)
  const historyTrigger = useRef(null)
  const deletedDialog = useRef(null)
  const sectionActionsToggle = useRef(null)
  const sectionActions = useRef(null)
  const [sectionActionsOpen, setSectionActionsOpen] = useState(false)
  const concurrentWrites = hosted && status?.concurrentWrites === true
  const publicationInProgress = publishing || !!status?.running || !!status?.releaseBlocked
  const writeLock = concurrentWrites ? '' : statusUnavailable || (!publishing && status?.running && status.verifying)
    ? 'Du kan redigera. Sparning öppnas när publiceringsstatus är verifierad.'
    : publicationInProgress ? 'Du kan redigera. Sparning öppnas när publiceringen är klar.'
    : !status ? 'Kontrollerar om sparning är tillgänglig.' : ''
  const changeSection = useCallback(next => {
    reads.invalidate()
    const current = activePage.current
    if (next === current) return
    scrollPositions.current[current] = workspace.current?.scrollTop || 0
    activePage.current = next
    setVisited(previous => ({ ...previous, [current]: true, [next]: true }))
    setPage(next)
    setHistory(null)
    setDeleted(null)
    setError('')
    setRestoreStatus('')
    setSectionActionsOpen(false)
    setNavOpen(false)
  }, [reads])
  useEffect(() => {
    function onPopState() {
      const match = window.location.pathname.match(/^\/ab-admin-portal(?:\/([^/]+))?\/?$/)
      if (match) changeSection(Object.hasOwn(sections, match[1]) ? match[1] : 'bottles')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [changeSection])
  useEffect(() => {
    if (workspace.current) workspace.current.scrollTop = scrollPositions.current[page] || 0
    workspace.current?.focus({ preventScroll: true })
  }, [page])
  const refresh = useCallback(async (supersede = false) => {
    if (supersede !== true && refreshAbort.current && !refreshAbort.current.signal.aborted) return

    clearTimeout(refreshTimer.current)
    const request = ++statusRequest.current
    refreshAbort.current?.abort()
    const abort = new AbortController()
    refreshAbort.current = abort
    setCheckingStatus(true)
    try {
      const current = await localCmsRequest(direct ? '/revisions' : hosted ? '/publication?detail=summary' : '/publication', { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]) })
      if (typeof current?.pending !== 'boolean' || (hosted && typeof current.running !== 'boolean')) throw new Error('Ogiltig publiceringsstatus.')
      if (request !== statusRequest.current) return
      peerStarting.current = false
      setStatus(current)
      setStatusUnavailable(false)
      setStatusDirty(false)
      if (current.running || current.lastError || (current.requestedCommit && current.requestedCommit === current.publishedCommit)) {
        setPublicationError('')
      }
    } catch {
      if (request === statusRequest.current) setStatusUnavailable(true)
    } finally {
      if (refreshAbort.current === abort) refreshAbort.current = null
      if (request === statusRequest.current) setCheckingStatus(false)
    }
  }, [hosted, direct])
  useEffect(() => {
    if (!sectionActionsOpen) return
    const closeOutside = event => {
      if (!sectionActions.current?.contains(event.target)) setSectionActionsOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [sectionActionsOpen])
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
  const clearWorkspace = useCallback(() => {
    clearCmsSession()
    ++statusRequest.current
    refreshAbort.current?.abort()
    clearTimeout(refreshTimer.current)
    reads.invalidate()
    setSession(false)
    setPublishing(false)
    setStatus(null)
    setStatusUnavailable(false)
    setStatusDirty(false)
    setChanges(null)
    setVisited({})
    setSectionStates({})
    setSectionReloads({})
    revalidated.current = {}
    scrollPositions.current = {}
    setVersions({})
    setBottleUpdates({})
    setHistory(null)
    setDeleted(null)
    setNavOpen(false)
    setPublicationError('')
    setRestoreStatus('')
    setError('')
  }, [reads])
  const checkSession = useCallback(async () => {
    setCheckingSession(true)
    try {
      const current = await localCmsRequest('/session')
      setSession({ expiresAt: current.expiresAt })
      void refresh(true)
    } catch { /* The user can open a session when authentication is available. */ }
    finally { setCheckingSession(false) }
  }, [refresh])
  useEffect(() => { void checkSession() }, [checkSession])
  useEffect(() => {
    window.addEventListener(cmsSessionExpiredEvent, clearWorkspace)
    return () => window.removeEventListener(cmsSessionExpiredEvent, clearWorkspace)
  }, [clearWorkspace])
  useEffect(() => {
    if (!session?.expiresAt) return
    const timer = setTimeout(clearWorkspace, Math.max(0, session.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [session, clearWorkspace])
  const refreshAfterSave = useCallback(() => {
    ++statusRequest.current
    refreshAbort.current?.abort()
    clearTimeout(refreshTimer.current)
    setCheckingStatus(true)
    setStatusDirty(true)
    setChanges(null)
    refreshTimer.current = setTimeout(refresh, 200)
    publicationChannel.current?.postMessage('content-changed')
  }, [refresh])
  const saveCallbacks = useMemo(() => Object.fromEntries(Object.keys(sections).map(key => [
    key, revision => {
      if (revision) sectionCallbacks[key].onReadRevision(revision)
      refreshAfterSave()
    },
  ])), [sectionCallbacks, refreshAfterSave])
  const expectedRevision = status?.revisions?.[page]
  const loadedRevision = sectionStates[page]?.revision
  useEffect(() => {
    if (expectedRevision === undefined || loadedRevision === undefined || expectedRevision === loadedRevision) return
    const previousAttempt = revalidated.current[page]
    if (previousAttempt?.revision === expectedRevision && Date.now() - previousAttempt.time < 15000) return
    revalidated.current[page] = { revision: expectedRevision, time: Date.now() }
    setSectionReloads(previous => ({ ...previous, [page]: (previous[page] || 0) + 1 }))
  }, [page, expectedRevision, loadedRevision, status])


  const { savedCommit, publishedCommit, pending: hasPendingChanges } = status || {}
  useEffect(() => {
    if (!hosted || !session || !hasPendingChanges || publicationInProgress || statusUnavailable ||
        checkingStatus || !savedCommit || !publishedCommit) return
    if (changes?.savedCommit === savedCommit && changes?.publishedCommit === publishedCommit) return
    const abort = new AbortController()
    const request = statusRequest.current
    const query = new URLSearchParams({ head: savedCommit, published: publishedCommit })
    void localCmsRequest('/publication/changes?' + query, {
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
    }).then(result => {
      if (!abort.signal.aborted && statusRequest.current === request &&
          result.savedCommit === savedCommit && result.publishedCommit === publishedCommit &&
          Number.isInteger(result.pendingCount)) setChanges(result)
    }).catch(() => { /* An estimate is optional when authoritative status is known. */ })
    return () => abort.abort()
  }, [hosted, session, hasPendingChanges, publicationInProgress, statusUnavailable, checkingStatus, savedCommit, publishedCommit, changes])

  useEffect(() => () => {
    ++statusRequest.current
    refreshAbort.current?.abort()
    clearTimeout(refreshTimer.current)
  }, [])

  useEffect(() => {
    if (!session) return
    function markPublishing(blockWrites = false) {
      ++statusRequest.current
      refreshAbort.current?.abort()
      clearTimeout(refreshTimer.current)
      setCheckingStatus(false)
      setStatus(current => ({ ...current, running: true, verifying: true, ...(blockWrites ? { concurrentWrites: false } : {}) }))
    }
    const onBlocked = () => { markPublishing(true); void refresh() }
    const onVisible = event => { if (!document.hidden) void refresh(event.type === 'online' || event.persisted === true) }
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(publicationChannelName) : null
    if (channel) {
      channel.onmessage = event => {
        if (event.data === 'starting') {
          peerStarting.current = true
          markPublishing()
        }
        if (event.data === 'check') void refresh(true)
        if (event.data === 'content-changed') { setStatusDirty(true); void refresh(true) }
        if (event.data === 'session-changed') {
          clearWorkspace()
          void checkSession()
        }
      }
      publicationChannel.current = channel
    }
    window.addEventListener(cmsPublicationLockEvent, onBlocked)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    window.addEventListener('pageshow', onVisible)
    return () => {
      peerStarting.current = false
      publicationChannel.current = null
      channel?.close()
      window.removeEventListener(cmsPublicationLockEvent, onBlocked)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
      window.removeEventListener('pageshow', onVisible)
    }
  }, [session, refresh, clearWorkspace, checkSession])

  useEffect(() => {
    if (direct || !session || publishing || checkingStatus) return
    const observing = status?.running || status?.releaseBlocked || statusUnavailable
    if (!hosted && !observing) return
    const timer = setTimeout(() => { if (!document.hidden) void refresh() }, observing ? 5000 : 30000)
    return () => clearTimeout(timer)
  }, [direct, hosted, session, status, statusUnavailable, publishing, checkingStatus, refresh])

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
    if (!restoreStatus) return
    const timer = setTimeout(() => setRestoreStatus(''), 6000)
    return () => clearTimeout(timer)
  }, [restoreStatus])
  useEffect(() => {
    if (!deletedDialogOpen) return
    const modal = deletedDialog.current
    modal.showModal()
    return () => {
      modal.close()
      const opener = sectionActionsToggle.current || workspace.current
      opener?.focus()
    }
  }, [deletedDialogOpen])
  async function open(event) {
    event.preventDefault()
    const body = direct ? Object.fromEntries(new FormData(event.currentTarget)) : {}
    setError(''); setBusy(true)
    try {
      const current = await localCmsRequest('/session', { method: 'POST', body })
      setSession({ expiresAt: current.expiresAt })
      if (typeof BroadcastChannel === 'function') {
        const channel = new BroadcastChannel(publicationChannelName)
        channel.postMessage('session-changed')
        channel.close()
      }
      void refresh(true)
    }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  async function publish() {
    if (publicationAttempt.current || peerStarting.current || statusUnavailable || publicationInProgress || busy || savingContent || deletingContent || restoreLocks.current.size || (hosted && getCmsOperations().length) ||
        hasUnsavedChanges || writeLock || checkingStatus || !status?.pending) return
    publicationAttempt.current = true
    ++statusRequest.current
    refreshAbort.current?.abort()
    clearTimeout(refreshTimer.current)
    setCheckingStatus(false)
    setPublicationError('')
    setPublishing(true)
    async function dispatch() {
      publicationChannel.current?.postMessage('starting')
      const startedAt = statusRequest.current
      const result = await localCmsRequest('/publish', {
        method: 'POST', body: {}, signal: hosted ? AbortSignal.timeout(90000) : undefined,
      })
      // A verified status read supersedes the dispatch response.
      if (result.running && startedAt === statusRequest.current) {
        setStatus(result)
        setCheckingStatus(false)
        setStatusUnavailable(false)
      } else {
        await refresh()
      }
    }
    try {
      if (navigator.locks?.request) {
        await navigator.locks.request('august-cms-publish', { ifAvailable: true }, lock => lock ? dispatch() : refresh())
      } else {
        await dispatch()
      }
    } catch (error) {
      setPublicationError(hosted ? error.message : 'Publiceringen misslyckades.')
      await refresh()
    } finally {
      publicationAttempt.current = false
      setPublishing(false)
      publicationChannel.current?.postMessage('check')
    }
  }
  function closeHistory() { reads.invalidate(); setHistory(null) }
  function closeDeleted() { reads.invalidate(); setDeleted(null); setError('') }
  function showHistory(item, opener) {
    historyTrigger.current = opener
    setHistory(null)
    setDeleted(null)
    setError('')
    void reads.read(() => localCmsRequest(`/items/${item.id}/history`),
      entries => setHistory({ item, entries }), err => setError(err.message))
  }
  function showDocumentHistory() {
    setSectionActionsOpen(false)
    historyTrigger.current = sectionActionsToggle.current
    historyTrigger.current?.focus()
    setHistory(null)
    setDeleted(null)
    setError('')
    void reads.read(() => localCmsRequest(`/content/${page}/history`),
      entries => setHistory({ document: page, item: { namn: sections[page].label }, entries }), err => setError(err.message))
  }
  function showDeleted() {
    setSectionActionsOpen(false)
    sectionActionsToggle.current?.focus()
    setError('')
    void reads.read(() => localCmsRequest('/items/deleted'), setDeleted, err => setError(err.message))
  }
  function setRestoreLock(scope, locked) {
    if (locked) restoreLocks.current.add(scope)
    else restoreLocks.current.delete(scope)
    setRestoring(previous => ({ ...previous, [scope]: locked }))
  }
  async function refreshBottle(id) {
    const groups = await readCmsBottle(id, hosted)
    setBottleUpdates(previous => ({ ...previous, [id]: groups }))
  }
  function refreshDocument(key) {
    setVersions(previous => ({ ...previous, [key]: (previous[key] || 0) + 1 }))
  }
  async function recoverOperation(entry, receipt) {
    setRestoreStatus('')
    refreshAfterSave()
    if (entry.scope.startsWith('bottles/')) {
      await refreshBottle(entry.scope.slice('bottles/'.length))
    } else if (entry.scope === 'media') {
      return receipt.result?.url ? `Bilden är sparad. Bildadress: ${receipt.result.url}` : 'Bilden är sparad.'
    } else if (sectionStateRef.current[entry.scope]?.dirty) {
      return 'Ändringen är sparad. Ditt öppna utkast finns kvar. Kopiera eventuella nyare ändringar innan du laddar om vyn.'
    } else refreshDocument(entry.scope)
    return 'Ändringen är sparad.'
  }
  async function restoreDeleted(item) {
    const scope = `bottles/${item.id}`
    if (writeLock || restoreLocks.current.has(scope) || operations.some(entry => entry.scope === scope)) return
    setRestoreLock(scope, true)
    setError('')
    try {
      await localCmsRequest(`/items/${item.id}/restore`, { method: 'POST', operationLabel: item.name, body: { commit: item.restoreCommit, revision: null } })
      setDeleted(previous => previous?.filter(bottle => bottle.id !== item.id || bottle.restoreCommit !== item.restoreCommit))
      setRestoreStatus('Flaskan har återställts.')
      refreshAfterSave()
      try { await refreshBottle(item.id) }
      catch { setError('Flaskan återställdes. Ladda om sidan för att uppdatera listan.') }
    } catch (err) {
      setError(err.message)
    } finally {
      setRestoreLock(scope, false)
    }
  }
  async function restore(commit, revision) {
    if (!history) return
    const target = history
    const scope = target.document || `bottles/${target.item.id}`
    if (restoreLocks.current.has(scope) || writeLock || operations.some(entry => entry.scope === scope) ||
        (target.document && (sectionStates[scope]?.saving || sectionStates[scope]?.deleting))) return
    setRestoreLock(scope, true)
    try {
      if (target.document && sectionStateRef.current[scope]?.dirty &&
          !await confirm('Den sparade versionen återställs. Ditt öppna utkast finns kvar.',
            'Återställ versionen', 'Återställ')) return
      const path = target.document ? `/content/${target.document}/restore` : `/items/${target.item.id}/restore`
      await localCmsRequest(path, { method: 'POST', operationLabel: target.item.namn, body: { commit, revision } })
      setHistory(current => current === target ? null : current)
      if (target.document) {
        if (!sectionStateRef.current[scope]?.dirty) refreshDocument(scope)
        else setError('Versionen har återställts. Ditt öppna utkast finns kvar. Kopiera eventuella nyare ändringar innan du laddar om vyn.')
      } else {
        try { await refreshBottle(target.item.id) }
        catch { setError('Versionen återställdes. Ladda om sidan för att uppdatera listan.') }
      }
      setRestoreStatus('Versionen har återställts.')
      refreshAfterSave()
    } catch (err) {
      if (err.unconfirmed) {
        setHistory(current => current === target ? null : current)
        setRestoreStatus(err.message)
      } else return err.message
    } finally {
      setRestoreLock(scope, false)
    }
  }
  if (!session) return <main className="admin-login-wrapper cms-admin">
    <div className="login-box">
      <h1>{hosted ? 'Innehållsredigering' : 'Lokal innehållsredigering'}</h1>
      {checkingSession ? <p role="status">Kontrollerar redigeringssessionen…</p> : <>
        {direct ? <form method="post" onSubmit={open}>
          <label>E-post<input required type="email" name="email" autoComplete="username" /></label>
          <label>Lösenord<input required type="password" name="password" autoComplete="current-password" /></label>
          <label>Engångskod<input required name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" /></label>
          <button className="btn-gold" disabled={busy}>Logga in</button>
        </form> : <>
        <p>{hosted ? 'Redigera och publicera webbplatsens innehåll.' : 'Redigera och publicera på den här datorn. Ingen databas eller produktionsmiljö används.'}</p>
        <p>{hosted ? 'Sparade ändringar publiceras först när du väljer Publicera.' : 'Detta är ett lokalt testläge, inte en inloggning för extern åtkomst.'}</p>
        <button className="btn-gold" onClick={open} disabled={busy}>{hosted ? 'Öppna redigering' : 'Öppna lokal redigering'}</button></>}
        {error && <p role="alert">{error}</p>}
      </>}
    </div>
  </main>
  const writeInProgress = savingContent || deletingContent || busy || Object.values(restoring).some(Boolean) || operations.some(entry => entry.state === 'running')
  const publicationProblem = statusUnavailable ? 'Publiceringsstatus är tillfälligt okänd.' : status?.lastError || publicationError
  const count = changes?.savedCommit === savedCommit && changes?.publishedCommit === publishedCommit
    ? changes?.pendingCount ?? status?.pendingCount : status?.pendingCount
  const pendingMessage = count === 1 ? '1 opublicerad ändring'
    : count > 1 ? `${count} opublicerade ändringar` : 'Opublicerade ändringar'
  const saveMessage = writeInProgress ? 'Sparar…' : hasUnsavedChanges ? 'Du har osparade ändringar.' : ''
  let publicationTone = 'working'
  let publicationMessage
  let supportingMessage
  if (publicationProblem && !publishing) {
    publicationTone = 'error'
    publicationMessage = publicationProblem
    supportingMessage = (status?.running && status.changesAfterRequest && concurrentWrites && 'Senare sparade ändringar väntar på nästa publicering.') ||
      writeLock || saveMessage || (status?.pending ? pendingMessage : '')
  } else if (publicationInProgress) {
    publicationTone = 'publishing'
    publicationMessage = publishing ? 'Startar publicering' : status?.releaseBlocked && !status.running
      ? 'Bekräftar koddriftsättning' : status?.verifying ? 'Bekräftar publicering' : 'Publicerar'
    supportingMessage = writeLock || (status?.running && status.changesAfterRequest
      ? 'Senare sparade ändringar väntar på nästa publicering.'
      : concurrentWrites ? 'Du kan fortsätta redigera och spara.' : '')
  } else if (!status || statusDirty) {
    publicationMessage = 'Kontrollerar status…'
  } else if (status.pending) {
    publicationMessage = pendingMessage
  } else {
    publicationTone = 'published'
    publicationMessage = direct ? 'Varje ändring publiceras när du sparar den.' : hosted ? 'Webbplatsen är uppdaterad.' : 'Den lokala förhandsvisningen är uppdaterad.'
  }

  supportingMessage = [supportingMessage, saveMessage !== supportingMessage ? saveMessage : ''].filter(Boolean).join(' ')

  const publishLabel = hosted ? 'Publicera ändringar' : 'Publicera lokalt'
  const actionLabel = statusUnavailable ? 'Kontrollera status'
    : publicationProblem && status?.pending && !publicationInProgress ? 'Försök igen' : publishLabel

  const publicLink = !direct && <a className="cms-public-link" href={(hosted ? '' : 'http://127.0.0.1:4322') + sections[page].publicUrl} target="_blank" rel="noreferrer">
    {page === 'bottles' ? 'Visa katalogen' : 'Visa publicerad sida'} <ArrowUpRight size={14} aria-hidden="true" />
  </a>
  const pageActions = <div ref={sectionActions} className="cms-section-page-actions"
    onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setSectionActionsOpen(false)
    }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || !sectionActionsOpen) return
      setSectionActionsOpen(false)
      sectionActionsToggle.current?.focus()
    }}>
    <button type="button" className="btn-icon cms-section-page-toggle" ref={sectionActionsToggle}
      aria-label={page === 'bottles' ? 'Fler åtgärder för flaskorna' : `Fler åtgärder för ${sections[page].label.toLowerCase()}`} aria-expanded={sectionActionsOpen} aria-controls="cms-section-page-actions"
      onClick={() => setSectionActionsOpen(value => !value)}>
      <Ellipsis size={22} aria-hidden="true" />
    </button>
    <div id="cms-section-page-actions" className="cms-section-action-panel" hidden={!sectionActionsOpen}>
      {publicLink}
      {page === 'bottles'
        ? <button type="button" className="cms-context-button" onClick={showDeleted}
            >Borttagna flaskor</button>
        : <button type="button" className="cms-context-button" onClick={showDocumentHistory}
            >Historik</button>}
    </div>
  </div>

  return <div className="admin-layout cms-admin" data-keyboard-open={keyboardOpen || undefined} data-publication-lock={!!writeLock || undefined}>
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
          aria-label="Meny för administration"
          onClick={() => setNavOpen(value => !value)}>
          <Menu size={18} aria-hidden="true" /> Meny
        </button>
      </div>
      <div id="cms-sidebar-panel" className={`sidebar-panel${navOpen ? ' is-open' : ''}`}>
      <nav className="sidebar-nav" aria-label="Administration">
        {navGroups.map(([group, keys]) => <div className="cms-nav-group" role="group" aria-labelledby={`cms-nav-${keys[0]}`} key={group}>
          <p className="cms-nav-group-label" id={`cms-nav-${keys[0]}`}>{group}</p>
          {keys.map(key => { const { label, Icon } = sections[key]; return (
          <a key={key} className={`nav-item${page === key ? ' active' : ''}`} href={`/ab-admin-portal/${key}/`}
            onClick={event => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              if (activePage.current !== key) window.history.pushState(null, '', event.currentTarget.href)
              changeSection(key)
            }}
            aria-current={page === key ? 'page' : undefined}>
            <Icon size={16} aria-hidden="true" /> {label}
          </a>
          ) })}
        </div>)}
      </nav>
      <div className="sidebar-footer"><button className="logout-btn-full" disabled={busy || savingContent || deletingContent} onClick={async () => {
        if (busy || savingContent || deletingContent || !await confirmDiscardChanges(hasUnsavedChanges)) return
        setBusy(true)
        try {
          await localCmsRequest('/session', { method: 'DELETE' })
          publicationChannel.current?.postMessage('session-changed')
          clearWorkspace()
        } catch (err) {
          if (err.status !== 401) setError(err.message)
        } finally { setBusy(false) }
      }}><LogOut size={16} aria-hidden="true" /> {hosted ? 'Stäng redigering' : 'Stäng lokal session'}</button></div>
      </div>
    </aside>
    <main className="admin-content-area">
      <section className="cms-publication-bar" aria-label="Publicering">
        <p className="cms-topbar-crumb" aria-hidden="true">
          {navGroups.find(([, keys]) => keys.includes(page))?.[0]}
          {navGroups.some(([, keys]) => keys.includes(page)) && <span className="cms-topbar-crumb-sep"> / </span>}
          {sections[page].label}
        </p>
        <div className="cms-publication-details" id="cms-publication-details" role="status" aria-atomic="true">
          <p id="cms-publication-state" className="cms-publication-state" data-state={publicationTone}>
            {publicationTone === 'published' ? <span className="cms-publication-confirmed">
              <CircleCheck size={16} aria-hidden="true" /> {publicationMessage}
            </span> : publicationTone === 'publishing'
              ? <>{publicationMessage}<span className="cms-publication-dots">…</span></>
              : publicationMessage}
          </p>
          {supportingMessage && <p className="cms-publication-note">{supportingMessage}</p>}
        </div>
        {!direct && <button type="button" className="btn-primary cms-publish-button"
          onClick={statusUnavailable ? () => refresh(true) : publish} aria-describedby="cms-publication-details"
          disabled={writeInProgress || checkingStatus || (statusUnavailable ? publishing : publicationInProgress || hasUnsavedChanges || operations.length > 0 || !status?.pending)}>
          {actionLabel}
        </button>}
      </section>
      <div className="cms-workspace-scroll" ref={workspace} tabIndex={-1}>
        {error && !history && !deleted && <p role="alert">{error}</p>}
        <p className="cms-content-feedback" role="status">{restoreStatus}</p>
        {hosted && <CmsOperationRecovery entries={operations} onConfirmed={recoverOperation} labels={operationLabels} writeLock={writeLock} />}
            {Object.entries(managers).map(([key, Manager]) => {
              const active = page === key
              if (!active && !visited[key]) return null
              const currentRevision = status?.revisions?.[key]
              const viewRevision = sectionStates[key]?.revision
              const docPending = key !== 'bottles' && (restoring[key] || operations.some(entry => entry.scope === key))
              const docStale = key !== 'bottles' && currentRevision !== undefined && viewRevision !== undefined && currentRevision !== viewRevision
              const docLock = docPending ? 'En sparåtgärd för det här innehållet pågår eller väntar på besked.'
                : docStale ? (sectionStates[key]?.dirty
                  ? 'Den sparade versionen har ändrats. Behåll utkastet medan du jämför med senaste versionen.'
                  : 'Kontrollerar aktuell sparad version.') : ''
              return <CmsWriteLock.Provider key={key} value={writeLock || docLock}>
              <div data-cms-section={key} hidden={!active}>
                {docStale && !docPending && !writeLock && <p className="cms-field-help" role="status">{docLock}</p>}
                <Manager key={versions[key] || 0} workspace={key === 'bottles'} paused={!active}
                  reload={sectionReloads[key]} pageActions={active ? pageActions : true} onSaved={saveCallbacks[key]} onHistory={showHistory}
                  {...(key === 'bottles' ? { bottleUpdates, restoring, hosted } : {})} {...sectionCallbacks[key]} />
              </div></CmsWriteLock.Provider>
            })}
        {history && <CmsHistoryDialog key={history.document || history.item.id}
          writeLock={writeLock || (operations.some(entry => entry.scope === (history.document || `bottles/${history.item.id}`)) ? 'En sparåtgärd väntar på besked.' : '')}
          history={history} opener={historyTrigger.current} busy={!!restoring[history.document || `bottles/${history.item.id}`]}
          onClose={closeHistory} onRestore={restore} />}
        {deleted && <dialog ref={deletedDialog} className="bottle-editor-dialog deleted-bottles-dialog"
          onCancel={event => { event.preventDefault(); closeDeleted() }}
          aria-labelledby="deleted-title" aria-describedby="deleted-description">
          <div className="manager-card deleted-bottles-panel">
            <div className="deleted-bottles-header">
              <div>
                <h2 id="deleted-title">Borttagna flaskor</h2>
                <p id="deleted-description">{direct ? 'Återställningen gäller direkt för den valda flaskan.' : 'Återställ en flaska till dryckeslistan i dashboarden. Publicera sedan ändringen.'}</p>
              </div>
              <button type="button" className="btn-icon deleted-bottles-close" aria-label="Stäng borttagna flaskor"
                onClick={closeDeleted}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {error && <p className="deleted-bottles-message" role="alert">{error}</p>}
            {writeLock && <p className="cms-field-help">{writeLock}</p>}
            {deleted.length === 0 ? <p className="deleted-bottles-message">Inga borttagna flaskor.</p> :
              <ul className="deleted-bottles-list" role="list">
                {deleted.map(item => <li key={item.id}>
                  <div>
                    <p className="deleted-bottle-name">{item.name}</p>
                    <p className="deleted-bottle-meta">
                      {item.category === 'rum' ? 'Rom' : 'Whisky'} · <time dateTime={item.deletedAt}>{new Date(item.deletedAt).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Stockholm' })}</time>
                    </p>
                  </div>
                  <button type="button" className="btn-secondary deleted-bottle-restore" disabled={!!writeLock || !!restoring[`bottles/${item.id}`] || operations.some(entry => entry.scope === `bottles/${item.id}`)} title={writeLock || undefined}
                    aria-busy={!!restoring[`bottles/${item.id}`]} onClick={() => restoreDeleted(item)}>
                    {restoring[`bottles/${item.id}`] ? 'Återställer…' : 'Återställ flaska'}
                  </button>
                </li>)}
              </ul>}
          </div>
        </dialog>}
      </div>
    </main>
  </div>
}
