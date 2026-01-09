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
  })

  const handleDelete = (id) => setItems(items.filter((i) => i.id !== id))

  const handleAdd = (e) => {
    e.preventDefault()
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
    })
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
    })
  }

  const handleSaveEdit = (id) => {
    const updated = items.map((it) =>
      it.id === id
        ? {
            ...it,
            ...editFormData,
            price: Number(editFormData.price),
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
        <h3>Add New Bottle</h3>
        <form className="form-row" onSubmit={handleAdd}>
          <input
            type="text"
            placeholder="Name & Details (e.g. Redbreast 15yo...)"
            className="input-name"
            value={newItem.name}
            onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
          />
          <input
            type="number"
            placeholder="Price"
            className="input-price"
            value={newItem.price}
            onChange={(e) => setNewItem({ ...newItem, price: e.target.value })}
          />
          <button type="submit" className="add-btn">
            Add Item
          </button>
        </form>
      </div>
    </div>
  )
}
