import { Fragment, useId, useRef, useState } from 'react'
import { ChevronRight, Edit2, Ellipsis, Plus, Search, X } from 'lucide-react'
import DrinkCard from '../DrinkCard'
import CmsPageHeader from './CmsPageHeader'

const categories = [['whiskey', 'Whiskey'], ['rums', 'Rom']]

export default function BottleList({
  visible, titleRef, activeTab, onCategoryChange, categorySize, searchTerm, onSearch,
  items, expandedId, onPreview, onAdd, onEdit, onHistory, onDelete, deleting,
  deleteError, status, formatAge, pageActions,
}) {
  const search = useRef(null)
  const id = useId()
  const [actionId, setActionId] = useState(null)
  const categoryLabel = categories.find(([key]) => key === activeTab)[1]
  const filtered = searchTerm.trim() !== ''

  function clearSearch() {
    onSearch('')
    search.current?.focus()
  }

  return <section hidden={!visible} className="cms-bottle-workspace" aria-labelledby={id + '-title'}>
    <CmsPageHeader title={<span id={id + '-title'}>Dryckeslista</span>} titleRef={titleRef} actions={pageActions} />

    <div className="cms-list-toolbar">
      <div className="tab-group cms-bottle-categories" role="group" aria-label="Dryckeskategori">
        {categories.map(([key, text]) => <button key={key} type="button"
          className={`tab-btn${activeTab === key ? ' active' : ''}`}
          aria-pressed={activeTab === key} onClick={() => { onCategoryChange(key); setActionId(null) }}>
          {text}
        </button>)}
      </div>
      <div className="cms-list-search" role="search">
        <Search size={18} aria-hidden="true" />
        <input ref={search} type="text" className="search-input-field" aria-label="Sök flaskor"
          placeholder="Sök flaskor" value={searchTerm} onChange={event => onSearch(event.target.value)} />
        {searchTerm && <button type="button" className="btn-icon" aria-label="Rensa sökning" onClick={clearSearch}>
          <X size={18} aria-hidden="true" />
        </button>}
      </div>
    </div>

    <div className="cms-bottle-list-heading">
      <p className="cms-result-count" role="status">
        {filtered ? `${items.length} av ${categorySize} flaskor` : `${items.length} ${items.length === 1 ? 'flaska' : 'flaskor'}`}
      </p>
      <button type="button" className="btn-secondary cms-bottle-add" aria-label="Lägg till flaska" onClick={onAdd} disabled={deleting}>
        <Plus size={16} aria-hidden="true" /> Lägg till
      </button>
    </div>
    <p className="cms-bottle-notice" role="status">{status}</p>
    {deleteError && <p role="alert">{deleteError}</p>}
    {items.length > 0 ? <table className="cms-bottle-table" role="table" aria-label={`Flaskor i ${categoryLabel}`}>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">Namn</th>
          <th role="columnheader" scope="col">Pris</th>
          <th role="columnheader" scope="col">Åtgärder</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.map(item => {
          const expanded = item.id === expandedId
          const actionsOpen = item.id === actionId
          const previewId = `${id}-preview-${item.id}`
          const actionsId = `${id}-actions-${item.id}`
          const buttonId = `${id}-button-${item.id}`
          const metadata = [formatAge(item.ålder), item.procent,
            item.lagerantal !== undefined && item.lagerantal !== null && item.lagerantal !== ''
              ? `${item.lagerantal} på lager` : '',
          ].filter(Boolean).join(' · ')

          return <Fragment key={item.id}>
            <tr role="row" className="cms-bottle-row">
              <th role="rowheader" scope="row" className="cms-bottle-name">
                <div className="cms-bottle-title">
                  <button type="button" className="cms-bottle-preview-trigger"
                    aria-expanded={expanded} aria-controls={expanded ? previewId : undefined}
                    aria-label={`Förhandsgranska ${item.namn}`} onClick={() => onPreview(item.id)}>
                    <ChevronRight size={16} aria-hidden="true" /> <span>{item.namn}</span>
                  </button>
                  {item.isActive === false && <span className="cms-bottle-hidden">Dold</span>}
                </div>
                {metadata && <div className="bottle-summary-meta">{metadata}</div>}
              </th>
              <td role="cell" className="cms-bottle-price">
                {item.pris !== undefined && item.pris !== null && item.pris !== '' ? `${item.pris} kr/cl` : '—'}
              </td>
              <td role="cell" className="cms-bottle-row-actions">
                <button type="button" className="btn-secondary cms-table-edit" disabled={deleting}
                  aria-label={`Redigera ${item.namn}`} onClick={event => onEdit(event, item)}>
                  <Edit2 size={16} aria-hidden="true" /> <span>Redigera</span>
                </button>
                <button id={buttonId} type="button" className="btn-icon" disabled={deleting}
                  aria-expanded={actionsOpen} aria-controls={actionsOpen ? actionsId : undefined}
                  aria-label={`Fler åtgärder för ${item.namn}`}
                  onKeyDown={event => {
                    if (event.key === 'Escape' && actionsOpen) setActionId(null)
                  }}
                  onClick={() => setActionId(actionsOpen ? null : item.id)}>
                  <Ellipsis size={20} aria-hidden="true" />
                </button>
              </td>
            </tr>
            {actionsOpen && <tr role="row" className="cms-bottle-details">
              <td role="cell" colSpan={3}>
                <div id={actionsId} className="cms-bottle-more-actions" role="group" aria-labelledby={buttonId}
                  onKeyDown={event => {
                    if (event.key !== 'Escape') return
                    setActionId(null)
                    document.getElementById(buttonId)?.focus()
                  }}>
                  {onHistory && <button type="button" className="btn-secondary" disabled={deleting}
                    onClick={event => onHistory(item, event.currentTarget)}>Historik</button>}
                  <button type="button" className="btn-secondary danger" disabled={deleting}
                    onClick={event => onDelete(event, item)}>Ta bort flaska</button>
                </div>
              </td>
            </tr>}
            {expanded && <tr role="row" className="cms-bottle-details">
              <td role="cell" colSpan={3}>
                <div id={previewId} className="bottle-public-preview cms-public-preview">
                  <p>Förhandsvisning av den publika dryckeslistan</p>
                  <ul className="dryck-list"><DrinkCard item={item} defaultExpanded /></ul>
                </div>
              </td>
            </tr>}
          </Fragment>
        })}
      </tbody>
    </table> : <div className="cms-list-empty">
      <p>{filtered ? 'Inga flaskor matchar sökningen.' : `Det finns inga flaskor i kategorin ${categoryLabel}.`}</p>
      {filtered && <button type="button" className="btn-secondary" onClick={clearSearch}>Rensa sökning</button>}
    </div>}
  </section>
}
