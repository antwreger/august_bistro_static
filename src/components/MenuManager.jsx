import React, { useState } from 'react'
import '../index.css'

// If you want initial content, it can be seeded here
const INITIAL_DATA = [
  {
    id: 1,
    name: "Springbank 10yo",
    age: "10 yo",
    abv: "54.1%",
    cask: "Bourbon & PX",
    peat: "Lätt rökig, 20ppm",
    distillery: "Springbank",
    region: "Campbeltown",
    country: "Skottland",
    importer: "Symposion AB",
    bottler: "Cadenhead's",
    style: "Single Malt",
    price: 55,
    tags: ['organic', 'single-cask'],
  },
  { id: 2, name: 'Athru Annacoona 14yo - Single Malt (48%)', price: 65 },
  { id: 3, name: 'Blackadder - A Drop of The Irish - Single Malt (46%)', price: 50 },
  { id: 4, name: 'Boann - Madeira Cask - Single Pot Still (47%)', price: 50 },
  { id: 5, name: 'Boann - Marsala Cask - Single Pot Still (47%)', price: 50 },
  { id: 6, name: 'Boann - PX Cask - Single Pot Still (47%)', price: 50 },
  { id: 7, name: 'Clan Colla 11yo - Malt & Grain (46%)', price: 48 },
  { id: 8, name: 'Fercullen 21yo - P.X. & Oloroso Cask - Single Malt (46%)', price: 85 },
  { id: 9, name: 'Glendalough - Single Cask Madeira Finish - Single Grain (42%)', price: 30 },
  { id: 10, name: 'Redbreast 12yo - Single Pot Still (40%)', price: 45 },
]

export default function MenuManager() {
  const [items, setItems] = useState(INITIAL_DATA)
  const [showAddModal, setShowAddModal] = useState(false)
  const [newItem, setNewItem] = useState({
    name: '',
    price: '',
    age: '',
    abv: '',
    cask: '',
    peat: '',
    distillery: '',
    region: '',
    country: '',
    importer: '',
    bottler: '',
    style: '',
    tags: '',
  })
  const [editingId, setEditingId] = useState(null)
  const [editFormData, setEditFormData] = useState({
    name: '',
    price: '',
    age: '',
    abv: '',
    cask: '',
    peat: '',
    distillery: '',
    region: '',
    country: '',
    importer: '',
    bottler: '',
    style: '',
    tags: '',
  })

  const handleDelete = (id) => setItems(items.filter((i) => i.id !== id))

  const handleAdd = (e) => {
    if (e && e.preventDefault) e.preventDefault()
    if (!newItem.name || !newItem.price) return
    const next = {
      id: Date.now(),
      name: newItem.name,
      price: Number(newItem.price),
      age: newItem.age,
      abv: newItem.abv,
      cask: newItem.cask,
      peat: newItem.peat,
      distillery: newItem.distillery,
      region: newItem.region,
      country: newItem.country,
      importer: newItem.importer,
      bottler: newItem.bottler,
      style: newItem.style,
      tags: newItem.tags ? newItem.tags.split(',').map((s) => s.trim()).filter(Boolean) : [],
    }
    setItems([...items, next])
    setNewItem({
      name: '',
      price: '',
      age: '',
      abv: '',
      cask: '',
      peat: '',
      distillery: '',
      region: '',
      country: '',
      importer: '',
      bottler: '',
      style: '',
      tags: '',
    })
    setShowAddModal(false)
  }

  const handleEditClick = (item) => {
    setEditingId(item.id)
    setEditFormData({
      name: item.name || '',
      price: item.price || '',
      age: item.age || '',
      abv: item.abv || '',
      cask: item.cask || '',
      peat: item.peat || '',
      distillery: item.distillery || '',
      region: item.region || '',
      country: item.country || '',
      importer: item.importer || '',
      bottler: item.bottler || '',
      style: item.style || '',
      tags: item.tags ? item.tags.join(', ') : '',
    })
  }

  const handleSaveEdit = (id) => {
    const updated = items.map((it) =>
      it.id === id
        ? {
            ...it,
            ...editFormData,
            price: Number(editFormData.price),
            tags: editFormData.tags ? editFormData.tags.split(',').map((s) => s.trim()).filter(Boolean) : [],
          }
        : it
    )
    setItems(updated)
    setEditingId(null)
  }

  return (
    <div className="menu-container admin-panel">
      <div className="menu-header">
        <h1>Whisk(e)y</h1>
      </div>

      <div className="sub-header">
        <span>Irland</span>
        <span>kr/cl</span>
      </div>

      <ul className="menu-list">
        {items.map((item) => (
          <li key={item.id}>
            {editingId === item.id ? (
              <div className="edit-row">
                <input
                  type="text"
                  className="input-name"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                />
                <input
                  type="number"
                  className="input-price"
                  value={editFormData.price}
                  onChange={(e) => setEditFormData({ ...editFormData, price: e.target.value })}
                />
                <input
                  type="text"
                  placeholder="age"
                  value={editFormData.age}
                  onChange={(e) => setEditFormData({ ...editFormData, age: e.target.value })}
                />
                <input
                  type="text"
                  placeholder="abv"
                  value={editFormData.abv}
                  onChange={(e) => setEditFormData({ ...editFormData, abv: e.target.value })}
                />
                <input
                  type="text"
                  placeholder="tags (comma separated)"
                  value={editFormData.tags}
                  onChange={(e) => setEditFormData({ ...editFormData, tags: e.target.value })}
                />
                <div className="actions">
                  <button className="save-btn" onClick={() => handleSaveEdit(item.id)}>
                    Save
                  </button>
                  <button onClick={() => setEditingId(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div className="menu-item">
                <div className="item-info">
                  <h4 className="item-name">{item.name}</h4>
                  <div className="item-description">
                    {item.age ? <span>{item.age} · </span> : null}
                    {item.abv ? <span>{item.abv} · </span> : null}
                    {item.cask ? <span>{item.cask} · </span> : null}
                    {item.peat ? <span>{item.peat} · </span> : null}
                    {item.distillery ? <span>{item.distillery} · </span> : null}
                    {item.region ? <span>{item.region} · </span> : null}
                    {item.country ? <span>{item.country}</span> : null}
                    {item.style ? <div style={{ marginTop: 6 }}>{item.style}</div> : null}
                    {item.importer || item.bottler ? (
                      <div style={{ marginTop: 6, color: 'rgba(255,255,255,0.7)' }}>
                        {item.importer ? <span>Importer: {item.importer}</span> : null}
                        {item.bottler ? <span> {item.importer ? ' · ' : ''}Bottler: {item.bottler}</span> : null}
                      </div>
                    ) : null}

                    {item.tags && item.tags.length > 0 ? (
                      <div className="tag-list" style={{ marginTop: 8 }}>
                        {item.tags.map((t, i) => (
                          <span className="tag" key={i}>{t}</span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="item-price">{item.price} kr</div>
                <div className="actions">
                  <button onClick={() => handleEditClick(item)}>Edit</button>
                  <button className="delete-btn" onClick={() => handleDelete(item.id)}>
                    X
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="add-form">
        <button className="add-btn" onClick={() => setShowAddModal(true)}>
          Add New Bottle
        </button>
      </div>

      {showAddModal ? (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add New Bottle</h3>
            <form onSubmit={handleAdd} className="modal-form">
              <div className="modal-row">
                <label>Namn</label>
                <input value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Ålder</label>
                <input value={newItem.age} onChange={(e) => setNewItem({ ...newItem, age: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Procent (ABV)</label>
                <input value={newItem.abv} onChange={(e) => setNewItem({ ...newItem, abv: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Fat (Cask)</label>
                <input value={newItem.cask} onChange={(e) => setNewItem({ ...newItem, cask: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Rökighet</label>
                <input value={newItem.peat} onChange={(e) => setNewItem({ ...newItem, peat: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Destilleri</label>
                <input value={newItem.distillery} onChange={(e) => setNewItem({ ...newItem, distillery: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Region</label>
                <input value={newItem.region} onChange={(e) => setNewItem({ ...newItem, region: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Land</label>
                <input value={newItem.country} onChange={(e) => setNewItem({ ...newItem, country: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Importör</label>
                <input value={newItem.importer} onChange={(e) => setNewItem({ ...newItem, importer: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Buteljerare</label>
                <input value={newItem.bottler} onChange={(e) => setNewItem({ ...newItem, bottler: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Stil</label>
                <input value={newItem.style} onChange={(e) => setNewItem({ ...newItem, style: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Pris (kr/cl)</label>
                <input type="number" value={newItem.price} onChange={(e) => setNewItem({ ...newItem, price: e.target.value })} />
              </div>
              <div className="modal-row">
                <label>Tags (komma-separerade)</label>
                <input type="text" placeholder="organic, limited, single-cask" value={newItem.tags} onChange={(e) => setNewItem({ ...newItem, tags: e.target.value })} />
              </div>

              <div className="modal-actions">
                {/* talk to DB */}
                <button type="submit" className="add-btn" onClick={handleAddBottle()}>Add Bottle</button>
                <button type="button" onClick={() => { setShowAddModal(false); setNewItem({ name: '', price: '', age: '', abv: '', cask: '', peat: '', distillery: '', region: '', country: '', importer: '', bottler: '', style: '', tags: '' }) }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function handleAddBottle() {
  // Implementation for adding a new bottle to the menu
  console.log('Add bottle functionality to be implemented');
}
