import { useState } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { ChartNoAxesColumn, CookingPot, Heart, Inbox, LayoutGrid, Package, Store, Tag, Users } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { Empty, ErrorBox, Field, Modal, Panel, Resource } from '../components/ui'
import { useOrderUpdates } from '../hooks/useOrderUpdates'
import { useResource } from '../hooks/useResource'
import { notify } from '../redux/store'
import { asset, message, patch, post, remove } from '../services/api'
import { date, money, paymentLabel, stages, statusLabel } from '../utils/format'

const links = [
  ['', 'Overview', ChartNoAxesColumn], ['foods', 'Food items', CookingPot], ['categories', 'Categories', LayoutGrid],
  ['restaurants', 'Restaurants', Store], ['orders', 'Orders', Package], ['coupons', 'Coupons & discounts', Tag],
  ['users', 'Customers', Users], ['reviews', 'Reviews', Heart], ['messages', 'Support inbox', Inbox],
]
export default function AdminLayout() {
  return <div className="wrap inside"><div className="page-title"><div className="section-head"><h1>Admin dashboard</h1><Link className="button outline" to="/account">My account</Link></div><p>Manage your kitchens, dishes, customers, and orders.</p></div>
    <div className="dashboard-grid"><aside className="dashboard-nav panel" aria-label="Admin navigation">{links.map(([path, title, Icon]) => <NavLink end={!path} key={title} to={'/admin' + (path ? '/' + path : '')}><Icon size={18} />{title}</NavLink>)}</aside><div className="dashboard-content"><Outlet /></div></div>
  </div>
}
export function AdminOverview() {
  const chart = useResource('/admin/analytics')
  useOrderUpdates(chart.reload)
  return <Resource resource={chart}>{(data) => <div className="form-stack">
    <div className="stat-grid">{[['Revenue collected', money(data.revenue)], ['Orders', data.orders], ['Customers', data.customers], ['Restaurants', data.restaurants]].map(([label, value]) => <div className="stat-card" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <Panel title="Sales over the last 14 days" subtitle="Cash collected and payments captured, grouped by day">
      <div className="sales-chart" role="img" aria-label={'Daily revenue: ' + data.series.map((day) => day.day + ' ' + money(day.total)).join(', ')}>
        {data.series.map((day) => <div className="bar-column" key={day.day} title={day.day + ' · ' + money(day.total)}><div style={{ height: Math.max(1, day.total / Math.max(1, ...data.series.map((item) => item.total)) * 100) + '%' }} /><span>{day.day.slice(8)}</span></div>)}
      </div>
    </Panel>
    <Panel title="Recent orders" action={<Link className="button outline" to="/admin/orders">Manage orders</Link>}><OrderTable rows={data.recent} /></Panel>
  </div>}</Resource>
}
const definitions = {
  foods: {
    title: 'Food items', singular: 'dish',
    fields: [['name', 'Name'], ['slug', 'URL slug'], ['description', 'Description', 'textarea'], ['restaurant', 'Restaurant', 'reference'], ['category', 'Category', 'reference'],
      ['price', 'Discounted price (₹)', 'money'], ['originalPrice', 'Original price (₹)', 'money'], ['image', 'Photo', 'image'],
      ['veg', 'Vegetarian', 'boolean'], ['available', 'Available', 'boolean'], ['featured', 'Trending', 'boolean'], ['bestseller', 'Bestseller', 'boolean'], ['options', 'Customisation options', 'options']],
    row: (item) => [item.name, money(item.price), item.available ? 'Available' : 'Sold out'],
  },
  categories: {
    title: 'Categories', singular: 'category', fields: [['name', 'Name'], ['slug', 'URL slug'], ['image', 'Photo', 'image']],
    row: (item) => [item.name, item.slug],
  },
  restaurants: {
    title: 'Restaurants', singular: 'restaurant', fields: [['name', 'Name'], ['slug', 'URL slug'], ['description', 'Description', 'textarea'],
      ['area', 'Neighbourhood'], ['rating', 'Rating', 'decimal'], ['eta', 'Delivery minutes', 'number'], ['image', 'Photo', 'image'], ['active', 'Open for orders', 'boolean']],
    row: (item) => [item.name, item.area + ' · ' + item.eta + ' min', item.active ? 'Open' : 'Closed'],
  },
  coupons: {
    title: 'Coupons & discounts', singular: 'coupon', fields: [['code', 'Code'], ['kind', 'Discount type', 'kind'],
      ['value', 'Discount (percent or ₹)', 'decimal'], ['minimum', 'Minimum subtotal (₹)', 'money'], ['cap', 'Maximum savings (₹, 0 for none)', 'money'],
      ['expires', 'Expiry date (optional)', 'date'], ['active', 'Active', 'boolean']],
    row: (item) => [item.code, (item.kind === 'percent' ? item.value + '%' : money(item.value)) + ' off', item.active ? 'Active' : 'Paused'],
  },
}
function initial(item, key, type) {
  if (type === 'boolean') return item[key] ?? !['featured', 'bestseller'].includes(key)
  if (type === 'money' || (key === 'value' && item.kind === 'fixed')) return item[key] === undefined ? (['cap', 'minimum'].includes(key) ? 0 : '') : item[key] / 100
  if (type === 'date') return item[key]?.slice(0, 10) || ''
  if (type === 'options') return item.options || []
  return item[key] ?? (key === 'kind' ? 'percent' : '')
}
function Editor({ kind, def, item, close, saved }) {
  const [values, setValues] = useState(() => Object.fromEntries(def.fields.map(([key, , type]) => [key, initial(item, key, type)])))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const categories = useResource(kind === 'foods' ? '/admin/categories' : null)
  const restaurants = useResource(kind === 'foods' ? '/admin/restaurants' : null)
  function change(key, value) {
    setValues((old) => ({ ...old, [key]: value, ...(key === 'name' && !item._id ? { slug: value.toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '') } : {}) }))
  }
  async function upload(file) {
    if (!file) return
    setUploading(true); setError('')
    try {
      const data = new FormData(); data.set('image', file)
      change('image', (await post('/admin/upload', data)).image)
    } catch (error) { setError(message(error)) } finally { setUploading(false) }
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('')
    const fields = Object.fromEntries(def.fields.map(([key, , type]) => {
      const value = values[key]
      if (type === 'date') return [key, value || null]
      if (type === 'money' || (key === 'value' && values.kind === 'fixed')) return [key, Math.round(Number(value) * 100)]
      if (type === 'number' || type === 'decimal') return [key, Number(value)]
      return [key, value]
    }))
    try {
      if (item._id) await patch('/admin/' + kind + '/' + item._id, fields)
      else await post('/admin/' + kind, fields)
      saved()
    } catch (error) { setError(message(error)) } finally { setBusy(false) }
  }
  function optionEdit(index, key, value) {
    change('options', values.options.map((option, position) => position === index ? { ...option, [key]: value } : option))
  }
  return <Modal title={(item._id ? 'Edit ' : 'Add ') + def.singular} close={() => { if (!busy && !uploading) close() }}><form className="form-stack" onSubmit={submit}>
    <div className="form-grid">{def.fields.map(([key, label, type]) => {
      const value = values[key]
      if (type === 'boolean') return <label className="check-row" key={key}><input type="checkbox" checked={value} onChange={(event) => change(key, event.target.checked)} />{label}</label>
      if (type === 'image') return <div className="wide photo-field" key={key}><Field label="Upload JPEG, PNG or WebP"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void upload(event.target.files[0])} /></Field>{value && <img src={asset(value)} alt="Current dish or category photo" />}<Field label="Image path"><input value={value} required onChange={(event) => change(key, event.target.value)} placeholder="/food/pizza.jpg" /></Field>{uploading && <p role="status">Uploading…</p>}</div>
      if (type === 'options') return <fieldset className="wide options" key={key}><legend>{label}</legend>{value.map((option, index) => <div className="option-editor" key={index}><Field label="Option name"><input value={option.name} required maxLength={55} onChange={(event) => optionEdit(index, 'name', event.target.value)} /></Field><Field label="Add-on price (₹)"><input type="number" min="0" step="0.01" required value={option.price / 100} onChange={(event) => optionEdit(index, 'price', Math.round(Number(event.target.value) * 100))} /></Field><button className="text-button danger" type="button" onClick={() => change('options', value.filter((_, position) => position !== index))}>Remove</button></div>)}<button className="button outline" type="button" disabled={value.length >= 8} onClick={() => change(key, [...value, { name: '', price: 0 }])}>Add option</button></fieldset>
      if (type === 'reference') return <Field key={key} label={label}><select value={value} required onChange={(event) => change(key, event.target.value)}><option value="">Choose {label.toLowerCase()}</option>{(key === 'restaurant' ? restaurants : categories).data?.map((record) => <option key={record._id} value={record._id}>{record.name}</option>)}</select></Field>
      if (type === 'kind') return <Field key={key} label={label}><select value={value} onChange={(event) => change(key, event.target.value)}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></Field>
      if (type === 'textarea') return <Field key={key} label={label} wide><textarea rows={3} required maxLength={kind === 'restaurants' ? 450 : 500} value={value} onChange={(event) => change(key, event.target.value)} /></Field>
      const number = ['number', 'decimal', 'money'].includes(type)
      return <Field key={key} label={label}><input type={number ? 'number' : type === 'date' ? 'date' : 'text'} step={number ? type === 'number' ? 1 : '0.01' : undefined} min={number ? 0 : undefined} required={type !== 'date'} value={value} onChange={(event) => change(key, event.target.value)} /></Field>
    })}</div>{(error || categories.error || restaurants.error) && <ErrorBox>{error || categories.error || restaurants.error}</ErrorBox>}
    <div className="button-row"><button className="button outline" type="button" disabled={busy || uploading} onClick={close}>Cancel</button><button className="button primary" disabled={busy || uploading}>{busy ? 'Saving…' : 'Save ' + def.singular}</button></div>
  </form></Modal>
}
export function AdminSection() {
  const { section } = useParams()
  if (definitions[section]) return <Crud key={section} kind={section} />
  if (['orders', 'users', 'reviews', 'messages'].includes(section)) return <Reports key={section} kind={section} />
  return <Empty title="Page not found" to="/admin" action="Back to dashboard" />
}
function Crud({ kind }) {
  const def = definitions[kind]
  const resource = useResource('/admin/' + kind)
  const dispatch = useDispatch()
  const [edit, setEdit] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  return <Panel title={def.title} action={<button className="button primary" onClick={() => setEdit({})}>Add {def.singular}</button>}>
    <div className="admin-filter"><Field label={'Find ' + def.title.toLowerCase()}><input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} /></Field></div>
    <Resource resource={resource}>{(items) => {
      const shown = items.filter((item) => def.row(item).join(' ').toLowerCase().includes(filter.trim().toLowerCase()))
      return shown.length ? <div className="record-stack">{shown.map((item) => {
        const [name, details, status] = def.row(item)
        return <div className="record admin-record" key={item._id}>{item.image && <img src={asset(item.image)} alt="" />}<div><strong>{name}</strong><small>{details}</small></div>{status && <span className="pill">{status}</span>}<div className="button-row"><button className="text-button" onClick={() => setEdit(item)}>Edit</button><button className="text-button danger" onClick={() => { setError(''); setDeleting(item) }}>Delete</button></div></div>
      })}</div> : <Empty title="No matching records" to={null} />
    }}</Resource>
    {edit && <Editor kind={kind} def={def} item={edit} close={() => setEdit(null)} saved={() => { setEdit(null); resource.reload(); dispatch(notify('Changes saved.')) }} />}
    {deleting && <Modal title={'Delete ' + def.singular + '?'} close={() => { if (!busy) setDeleting(null) }}><p>{def.row(deleting)[0]} will be removed from the active catalog.</p>{error && <ErrorBox>{error}</ErrorBox>}<div className="button-row"><button className="button outline" disabled={busy} onClick={() => setDeleting(null)}>Keep record</button><button className="button primary" disabled={busy} onClick={async () => {
      setBusy(true)
      try { await remove('/admin/' + kind + '/' + deleting._id); setDeleting(null); resource.reload(); dispatch(notify('Record deleted.')) }
      catch (error) { setError(message(error)) } finally { setBusy(false) }
    }}>Delete</button></div></Modal>}
  </Panel>
}
function OrderTable({ rows, update }) {
  return rows.length ? <div className="record-stack">{rows.map((order) => {
    const next = stages[stages.findIndex(([value]) => value === order.status) + 1]
    const allowCancel = ['placed', 'confirmed'].includes(order.status)
    return <div className="record admin-order" key={order._id}><div><strong>{order.number}</strong><small>{order.user?.name} · {date(order.createdAt)}</small><small>{paymentLabel(order.method)} · {paymentLabel(order.paymentStatus)}</small>{update && <details><summary>Order details</summary><p>{order.lines.map((line) => line.quantity + ' × ' + line.name).join(', ')}</p><p>{[order.address.house, order.address.street, order.address.city, order.address.pin].join(', ')} · {order.address.phone}</p>{order.instructions && <p>{order.instructions}</p>}</details>}</div><span className="pill">{statusLabel(order.status)}</span><strong>{money(order.totals.total)}</strong>
      {update && order.status !== 'cancelled' && (next || allowCancel) && <select aria-label={'Update ' + order.number + ' status'} value="" onChange={(event) => update(order._id, event.target.value)}><option value="">Update status</option>{next && <option value={next[0]}>{next[1]}</option>}{allowCancel && <option value="cancelled">Cancel order</option>}</select>}</div>
  })}</div> : <Empty title="There are no orders yet" to={null} />
}
function Reports({ kind }) {
  const resource = useResource('/admin/' + kind)
  const dispatch = useDispatch()
  const [busy, setBusy] = useState(false)
  useOrderUpdates(resource.reload)
  const title = links.find(([path]) => path === kind)[1]
  async function change(id, input) {
    if (busy) return
    setBusy(true)
    try { await patch('/admin/' + kind + '/' + id, input); resource.reload(); dispatch(notify('Changes saved.')) }
    catch (error) { dispatch(notify(message(error), 'error')) } finally { setBusy(false) }
  }
  return <Panel title={title}><Resource resource={resource}>{(items) => kind === 'orders' ? <OrderTable rows={items} update={(id, status) => change(id, { status })} /> : items.length ?
    <div className="record-stack">{items.map((item) => <div className="record" key={item._id}><div>
      <strong>{kind === 'reviews' ? item.food?.name : kind === 'messages' ? item.subject : item.name}</strong>
      <small>{kind === 'reviews' ? (item.user?.name || 'Customer') + ' · ' + item.rating + '/5' : item.email}</small>
      {kind === 'reviews' && <p>{item.comment}</p>}{kind === 'messages' && <p>{item.message}</p>}
      {kind === 'users' && <small>{item.role} · {item.active ? 'Active' : 'Suspended'}</small>}
    </div>{kind === 'users' && item.role === 'customer' && <button className="button outline" disabled={busy} onClick={() => change(item._id, { active: !item.active })}>{item.active ? 'Suspend' : 'Reactivate'}</button>}</div>)}</div>
    : <Empty title="No records yet" to={null} />}</Resource></Panel>
}
