import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Bell, CreditCard, Heart, LogOut, MapPin, Package, Settings, UserRound } from 'lucide-react'
import { motion } from 'framer-motion'
import { AddressFields, AddressText, addressValues } from '../components/Address'
import { FoodCard } from '../components/Food'
import { Empty, ErrorBox, Field, Modal, Panel, Resource, Totals } from '../components/ui'
import { useOrderUpdates } from '../hooks/useOrderUpdates'
import { useResource } from '../hooks/useResource'
import { actions, notify, signOut } from '../redux/store'
import { asset, message, patch, post, remove } from '../services/api'
import { date, money, paymentLabel, stages, statusLabel } from '../utils/format'
import { Password } from './Auth'

const tabs = [
  ['', 'Profile', UserRound], ['orders', 'My orders', Package], ['addresses', 'Saved addresses', MapPin],
  ['wishlist', 'Wishlist & favourites', Heart], ['notifications', 'Notifications', Bell],
  ['payments', 'Payment history', CreditCard], ['settings', 'Settings', Settings],
]
export function AccountLayout() {
  const user = useSelector((state) => state.user)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  return <div className="wrap inside">
    <div className="page-title"><h1>My account</h1><p>Good to see you, {user.name.split(' ')[0]}.</p></div>
    <div className="dashboard-grid">
      <aside className="dashboard-nav panel" aria-label="Account navigation">
        {tabs.map(([path, title, Icon]) => <NavLink end={!path} to={'/account' + (path ? '/' + path : '')} key={title}><Icon size={18} />{title}</NavLink>)}
        {user.role === 'admin' && <NavLink to="/admin"><Settings size={18} />Admin dashboard</NavLink>}
        <button className="danger" disabled={busy} onClick={async () => {
          setBusy(true)
          try { await signOut(); navigate('/'); dispatch(notify('Signed out.')) }
          catch (error) { dispatch(notify(message(error), 'error')) }
          finally { setBusy(false) }
        }}><LogOut size={18} />Sign out</button>
      </aside><div className="dashboard-content"><Outlet /></div>
    </div>
  </div>
}

export function Profile() {
  const user = useSelector((state) => state.user)
  const dispatch = useDispatch()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <Panel title="Personal profile"><form className="form-stack narrow" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try { dispatch(actions.updateUser(await patch('/auth/me', Object.fromEntries(new FormData(event.currentTarget))))); dispatch(notify('Profile updated.')) }
    catch (error) { setError(message(error)) } finally { setBusy(false) }
  }}><Field label="Name"><input name="name" required minLength={2} maxLength={70} defaultValue={user.name} /></Field>
    <Field label="Email address"><input type="email" value={user.email} readOnly /></Field>
    <Field label="Mobile number"><input name="phone" type="tel" maxLength={15} defaultValue={user.phone} /></Field>
    {error && <ErrorBox>{error}</ErrorBox>}<button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
  </form></Panel>
}

export function Addresses() {
  const resource = useResource('/account/addresses')
  const user = useSelector((state) => state.user)
  const dispatch = useDispatch()
  const [edit, setEdit] = useState(null)
  const [deleteAddress, setDelete] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function open(value) { setError(''); setEdit(value) }
  return <Panel title="Saved addresses" action={<button className="button primary" onClick={() => open({})}>Add address</button>}>
    <Resource resource={resource} count={2}>{(items) => items.length ? <div className="address-grid">{items.map((value) => <article className="address-card" key={value._id}><MapPin size={21} /><h3>{value.label}</h3><AddressText value={value} /><div className="button-row"><button className="text-button" onClick={() => open(value)}>Edit</button><button className="text-button danger" onClick={() => { setError(''); setDelete(value) }}>Remove</button></div></article>)}</div> : <Empty icon={MapPin} title="No saved addresses" text="Add an address to make your next checkout quicker." to={null} />}</Resource>
    {edit && <Modal title={edit._id ? 'Edit address' : 'Add address'} close={() => { if (!busy) setEdit(null) }}><form className="form-stack" onSubmit={async (event) => {
      event.preventDefault(); setError(''); setBusy(true)
      const values = addressValues(new FormData(event.currentTarget))
      try {
        if (edit._id) await patch('/account/addresses/' + edit._id, values)
        else await post('/account/addresses', values)
        setEdit(null); resource.reload(); dispatch(notify('Address saved.'))
      } catch (error) { setError(message(error)) } finally { setBusy(false) }
    }}><AddressFields value={edit} user={user} />{error && <ErrorBox>{error}</ErrorBox>}<button className="button primary" disabled={busy}>Save address</button></form></Modal>}
    {deleteAddress && <Modal title="Remove this address?" close={() => { if (!busy) setDelete(null) }}><AddressText value={deleteAddress} />{error && <ErrorBox>{error}</ErrorBox>}<div className="button-row"><button className="button outline" onClick={() => setDelete(null)} disabled={busy}>Keep address</button><button className="button primary" disabled={busy} onClick={async () => {
      setBusy(true)
      try { await remove('/account/addresses/' + deleteAddress._id); setDelete(null); resource.reload(); dispatch(notify('Address removed.')) }
      catch (error) { setError(message(error)) } finally { setBusy(false) }
    }}>Remove address</button></div></Modal>}
  </Panel>
}

export function Wishlist() {
  const resource = useResource('/account/wishlist')
  const ids = useSelector((state) => state.wishlist)
  return <Panel title="Wishlist & favourites"><Resource resource={resource} count={2}>{(items) => {
    const saved = items.filter((item) => ids.includes(item._id))
    return saved.length ? <div className="food-grid account-food">{saved.map((food) => <FoodCard food={food} key={food._id} />)}</div> : <Empty icon={Heart} title="Save dishes you love" text="Select the heart on a dish to find it here later." />
  }}</Resource></Panel>
}

export function Notifications() {
  const resource = useResource('/account/notifications')
  const dispatch = useDispatch()
  const [busy, setBusy] = useState(false)
  useOrderUpdates(resource.reload)
  return <Panel title="Notifications" action={resource.data?.some((notice) => !notice.read) && <button className="button outline" disabled={busy} onClick={async () => {
    setBusy(true)
    try { await patch('/account/notifications/read', {}); resource.reload() }
    catch (error) { dispatch(notify(message(error), 'error')) } finally { setBusy(false) }
  }}>Mark all as read</button>}>
    <Resource resource={resource} count={2}>{(items) => items.length ? <div className="record-stack">{items.map((item) =>
      <Link to={item.order ? '/orders/' + item.order : '/account'} className={'record ' + (!item.read ? 'unread' : '')} key={item._id}><Bell size={20} /><div><strong>{item.message}</strong><small>{date(item.createdAt)}</small></div>{!item.read && <span className="pill">New</span>}</Link>)}</div>
      : <Empty icon={Bell} title="You're all caught up" text="Order updates will appear here." to={null} />}</Resource>
  </Panel>
}

function OrderRow({ order, payment }) {
  return <Link to={'/orders/' + order._id} className="record"><Package size={20} /><div><strong>{order.number}</strong><small>{date(order.createdAt)} · {paymentLabel(order.method)}</small></div><span className="pill">{payment ? paymentLabel(order.paymentStatus) : statusLabel(order.status)}</span><strong>{money(order.totals.total)}</strong></Link>
}
export function Orders({ payment = false }) {
  const resource = useResource('/orders')
  useOrderUpdates(resource.reload)
  return <Panel title={payment ? 'Payment history' : 'My orders'}><Resource resource={resource} count={2}>{(items) => {
    const open = items.filter(({ status }) => !['delivered', 'cancelled'].includes(status))
    const past = items.filter(({ status }) => ['delivered', 'cancelled'].includes(status))
    if (!items.length) return <Empty icon={Package} title={payment ? 'No payments yet' : 'No orders yet'} text="Your order activity will appear here after checkout." />
    if (payment) return <div className="record-stack">{items.map((order) => <OrderRow key={order._id} order={order} payment />)}</div>
    return <div className="form-stack"><div><h3>Current orders</h3>{open.length ? <div className="record-stack">{open.map((order) => <OrderRow key={order._id} order={order} />)}</div> : <p className="muted">You have no active deliveries.</p>}</div>
      <div><h3>Previous orders</h3>{past.length ? <div className="record-stack">{past.map((order) => <OrderRow key={order._id} order={order} />)}</div> : <p className="muted">Your completed and cancelled orders will appear here.</p>}</div></div>
  }}</Resource></Panel>
}
export function SettingsPage() {
  const dispatch = useDispatch()
  const theme = useSelector((state) => state.theme)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <div className="form-stack"><Panel title="Appearance"><Field label="Colour theme"><select value={theme} onChange={(event) => dispatch(actions.theme(event.target.value))}><option value="light">Light</option><option value="dark">Dark</option></select></Field></Panel>
    <Panel title="Change password"><form className="form-stack narrow" onSubmit={async (event) => {
      event.preventDefault(); const form = event.currentTarget; setBusy(true); setError('')
      try { await post('/auth/change-password', Object.fromEntries(new FormData(form))); form.reset(); dispatch(notify('Password changed.')) }
      catch (error) { setError(message(error)) } finally { setBusy(false) }
    }}><Password label="Current password" name="current" /><Password label="New password" autoComplete="new-password" />
      {error && <ErrorBox>{error}</ErrorBox>}<button className="button primary" disabled={busy}>Update password</button></form></Panel>
  </div>
}

export function OrderDetail() {
  const { id } = useParams()
  const resource = useResource('/orders/' + encodeURIComponent(id))
  useOrderUpdates(resource.reload)
  return <div className="wrap inside receipt-page"><Link className="back-link" to="/account/orders">My orders</Link><Resource resource={resource} count={2}>{(data) => <OrderContent key={id} data={data} refresh={resource.reload} />}</Resource></div>
}
function OrderContent({ data: { order, reviews }, refresh }) {
  const [cancel, setCancel] = useState(false)
  const [reviewFood, setReview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const lines = useSelector((state) => state.lines)
  const applicable = ['placed', 'confirmed'].includes(order.status)
  const timeline = order.status === 'cancelled' ? [...stages.filter(([status]) => order.timeline.some((entry) => entry.status === status)), ['cancelled', 'Cancelled']] : stages
  async function mutate(path, input, success) {
    setBusy(true); setError('')
    try { await post('/orders/' + order._id + path, input); refresh(); setCancel(false); setReview(null); dispatch(notify(success)) }
    catch (error) { setError(message(error)) } finally { setBusy(false) }
  }
  async function reorder() {
    setBusy(true)
    try {
      const restored = new Map(lines.map((line) => [JSON.stringify([line.food, line.options]), { ...line }]))
      const value = await post('/catalog/quote', { lines: order.lines.map((line) => ({ food: line.food, quantity: line.quantity, options: line.options.map((option) => option.name) })), coupon: '' })
      for (const line of value.lines) {
        const options = line.options.map((option) => option.name).sort()
        const key = JSON.stringify([line.food, options])
        const current = restored.get(key)?.quantity || 0
        restored.set(key, { food: line.food, options, quantity: Math.min(20, line.quantity + current) })
      }
      if (!value.lines.length) return dispatch(notify('These dishes are no longer available.', 'error'))
      dispatch(actions.replaceCart([...restored.values()].slice(0, 35)))
      if (value.unavailable.length || restored.size > 35) dispatch(notify('Some selections could not be added. Check your cart.', 'error'))
      navigate('/cart')
    } catch (error) { dispatch(notify(message(error), 'error')) }
    finally { setBusy(false) }
  }
  return <>
    <div className="page-title"><span className="pill">{statusLabel(order.status)}</span><h1>Order {order.number}</h1><p>Placed {date(order.createdAt)}</p><div className="button-row no-print"><button className="button primary" disabled={busy} onClick={reorder}>Reorder</button><button className="button outline" onClick={() => window.print()}>Print receipt</button>{applicable && <button className="button outline danger" onClick={() => { setError(''); setCancel(true) }}>Cancel order</button>}</div></div>
    <div className="checkout-grid">
      <div className="form-stack">
        <Panel title="Order tracking" subtitle="Live order-status updates from QuickBite. Delivery movements are simulated." className="no-print">
          {!['delivered', 'cancelled'].includes(order.status) && <p className="eta">Estimated delivery: {date(new Date(+new Date(order.createdAt) + order.totals.eta * 60000))}</p>}
          <ol className="tracking">{timeline.map(([status, label]) => {
            const entry = order.timeline.find((event) => event.status === status)
            return <motion.li layout key={status} className={entry ? 'done' : ''}><span aria-hidden="true" /><div><strong>{label}</strong>{entry && <small>{date(entry.at)}</small>}</div></motion.li>
          })}</ol>
        </Panel>
        <Panel title="Items ordered">{order.lines.map((line) => <div className="cart-line receipt-line" key={JSON.stringify([line.food, line.options])}><img src={asset(line.image)} alt="" /><div><strong>{line.quantity} × {line.name}</strong><p>{line.restaurantName}</p>{line.options.length > 0 && <small>{line.options.map((option) => option.name).join(', ')}</small>}</div>
          {order.status === 'delivered' && (reviews.some((review) => review.food === line.food) ? <span className="pill no-print">Reviewed</span> : <button className="button outline no-print" onClick={() => { setError(''); setReview(line) }}>Rate dish</button>)}
        </div>)}</Panel>
      </div>
      <Panel title="Receipt" className="checkout-summary"><Totals totals={order.totals} /><p><strong>{paymentLabel(order.method)}</strong> · {paymentLabel(order.paymentStatus)}</p><h3>Delivery address</h3><AddressText value={order.address} />{order.instructions && <p>Instructions: {order.instructions}</p>}</Panel>
    </div>
    {cancel && <Modal title="Cancel this order?" close={() => { if (!busy) setCancel(false) }}><p>The kitchen will receive an update immediately.</p>{error && <ErrorBox>{error}</ErrorBox>}<div className="button-row"><button className="button outline" disabled={busy} onClick={() => setCancel(false)}>Keep order</button><button className="button primary" disabled={busy} onClick={() => mutate('/cancel', {}, 'Order cancelled.')}>Cancel order</button></div></Modal>}
    {reviewFood && <Modal title={'Review ' + reviewFood.name} close={() => { if (!busy) setReview(null) }}><form className="form-stack" onSubmit={(event) => {
      event.preventDefault(); const form = new FormData(event.currentTarget)
      void mutate('/reviews', { food: reviewFood.food, rating: Number(form.get('rating')), comment: form.get('comment') }, 'Review submitted.')
    }}><Field label="Rating"><select name="rating" defaultValue="5"><option value="5">5 · Excellent</option><option value="4">4 · Good</option><option value="3">3 · Okay</option><option value="2">2 · Disappointing</option><option value="1">1 · Poor</option></select></Field><Field label="Your review"><textarea name="comment" required minLength={3} maxLength={600} rows={4} /></Field>{error && <ErrorBox>{error}</ErrorBox>}<button className="button primary" disabled={busy}>Submit review</button></form></Modal>}
  </>
}
