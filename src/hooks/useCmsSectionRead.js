import { useEffect, useRef } from 'react'

export default function useCmsSectionRead({ load, apply, fail, onReadRevision, reload, attempt, blocked }) {
  const handlers = useRef(null)
  handlers.current = { load, apply, fail, onReadRevision, blocked }
  const settled = useRef(null)

  useEffect(() => {
    if (blocked || (settled.current && settled.current.reload === reload && settled.current.attempt === attempt)) return
    const abort = new AbortController()
    handlers.current.load(AbortSignal.any([abort.signal, AbortSignal.timeout(15000)])).then(value => {
      if (abort.signal.aborted || handlers.current.blocked) return
      settled.current = { reload, attempt }
      handlers.current.apply(value)
      handlers.current.onReadRevision?.(value.readRevision ?? value.revision)
    }).catch(error => {
      if (abort.signal.aborted || handlers.current.blocked) return
      settled.current = { reload, attempt }
      handlers.current.fail(error)
    })
    return () => abort.abort()
  }, [reload, attempt, blocked])
}
