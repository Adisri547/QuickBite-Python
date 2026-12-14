import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Banknote, Clock3, CreditCard, ShoppingBag, Trash2 } from 'lucide-react'
import { AddressFields, addressValues } from '../components/Address'
import { Quantity } from '../components/Food'
import { Empty, ErrorBox, Field, Modal, Panel, Totals } from '../components/ui'
import { useResource } from '../hooks/useResource'
import { actions, lineKey, notify } from '../redux/store'
import { asset, message, post } from '../services/api'
import { money } from '../utils/format'

function useQuote(lines, coupon) {
  const key = JSON.stringify({ lines, coupon })
  const [state, setState] = useState({ key: '', data: null, error: '' })
  useEffect(() => {
    let current = true
    if (lines.length) {
      post('/catalog/quote', JSON.parse(key)).then((data) => {
        if (current) setState({ key, data, error: '' })
      }).catch((error) => {
        if (current) setState({ key, data: null, error: message(error) })
      })
    }
    return () => { current = false }
  }, [key, lines.length])
  return { ...state, loading: Boolean(lines.length) && key !== state.key }
}

function useCoupon() {
  const [code, setCode] = useState(() => sessionStorage.getItem('quickbite.coupon') || '')
  const [draft, setDraft] = useState(code)
  const apply = () => {
    const value = draft.trim().toUpperCase()
    sessionStorage.setItem('quickbite.coupon', value)
    setCode(value); setDraft(value)
  }
  const clear = () => { sessionStorage.removeItem('quickbite.coupon'); setCode(''); setDraft('') }
  return { code, draft, setDraft, apply, clear }
}
function CouponInput({ coupon }) {
  return <div className="coupon-input"><Field label="Coupon code"><input value={coupon.draft} onChange={(event) => coupon.setDraft(event.target.value)} maxLength={24} placeholder="Enter code" onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); coupon.apply() } }} /></Field><button type="button" className="button outline" onClick={coupon.apply}>Apply</button>{coupon.code && <button type="button" className="icon-button" onClick={coupon.clear} aria-label="Remove coupon"><Trash2 size={18} /></button>}</div>
}
export function CartPage() {
  const lines = useSelector((state) => state.lines)
  const ready = useSelector((state) => state.ready)
  const coupon = useCoupon()
  const quote = useQuote(lines, coupon.code)
  const dispatch = useDispatch()
  const [confirm, setConfirm] = useState(false)
  return <div className="wrap inside">
    <div className="page-title"><h1>Shopping cart</h1><p>Order from multiple kitchens in one checkout. Delivery is ₹35 per kitchen.</p></div>
    {!ready ? <p role="status">Loading your cart…</p> : !lines.length ? <Empty icon={ShoppingBag} title="Your cart is empty" text="Find something you love and add it to your cart." /> :
      <div className="checkout-grid">
        <Panel title="Your items" action={<button className="text-button danger" onClick={() => setConfirm(true)}>Clear cart</button>}>
          {quote.loading && <p role="status">Updating prices…</p>}
          {quote.error && <ErrorBox>{quote.error}{coupon.code && <button className="text-button" onClick={coupon.clear}>Remove coupon</button>}</ErrorBox>}
          {quote.data?.unavailable.map((line) => <div className="cart-line" key={lineKey(line)}><div><strong>{line.name}</strong><p className="muted">Currently unavailable</p></div><button className="button outline" onClick={() => dispatch(actions.quantity({ key: lineKey(line), quantity: 0 }))}>Remove</button></div>)}
          {quote.data?.lines.map((line) => {
            const key = lineKey({ ...line, options: line.options.map((option) => option.name) })
            const quantity = lines.find((item) => lineKey(item) === key)?.quantity || 0
            return <div className="cart-line" key={key}><img src={asset(line.image)} alt="" /><div><strong>{line.name}</strong><p>{line.restaurantName}</p>{line.options.length > 0 && <small>{line.options.map((option) => option.name).join(', ')}</small>}</div><Quantity quantity={quantity} change={(value) => dispatch(actions.quantity({ key, quantity: value }))} /><strong>{money(quantity * (line.price + line.options.reduce((total, option) => total + option.price, 0)))}</strong><button className="icon-button clean" aria-label={'Remove ' + line.name} onClick={() => dispatch(actions.quantity({ key, quantity: 0 }))}><Trash2 size={17} /></button></div>
          })}
          <Link to="/menu" className="text-button">Continue browsing</Link>
        </Panel>
        <Panel title="Order summary" className="checkout-summary">
          <CouponInput coupon={coupon} />{quote.data && <Totals totals={quote.data.totals} />}
          <Link className={'button primary full' + ((!quote.data || quote.loading || quote.data.unavailable.length) ? ' disabled-link' : '')} to="/checkout" aria-disabled={!quote.data || quote.loading || !!quote.data.unavailable.length} onClick={(event) => { if (!quote.data || quote.loading || quote.data.unavailable.length) event.preventDefault() }}>Continue to checkout</Link>
        </Panel>
      </div>}
    {confirm && <Modal title="Clear your cart?" close={() => setConfirm(false)}><p>All dishes will be removed from your cart.</p><div className="button-row"><button className="button outline" onClick={() => setConfirm(false)}>Keep cart</button><button className="button primary" onClick={() => { dispatch(actions.replaceCart([])); coupon.clear(); setConfirm(false) }}>Clear cart</button></div></Modal>}
  </div>
}
export function Checkout() {
  const user = useSelector((state) => state.user)
  const lines = useSelector((state) => state.lines)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const saved = useResource('/account/addresses')
  const config = useResource('/catalog/config')
  const coupon = useCoupon()
  const quote = useQuote(lines, coupon.code)
  const [selected, setSelected] = useState('')
  const [method, setMethod] = useState('cod')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sim, setSim] = useState(null)
  const savedThisCheckout = useRef(new Set())
  const currentLines = useRef(lines)
  currentLines.current = lines
  const address = saved.data?.find((value) => value._id === selected)
  const attemptKey = 'quickbite.checkout.' + user.id
  function success(order, before) {
    if (JSON.stringify(currentLines.current) === before) dispatch(actions.replaceCart([]))
    sessionStorage.removeItem(attemptKey)
    coupon.clear()
    dispatch(notify('Order ' + order.number + ' placed.'))
    navigate('/orders/' + order._id, { replace: true })
  }
  async function checkout(event) {
    event.preventDefault()
    if (busy || quote.loading || !quote.data || quote.data.unavailable.length) return
    const fields = new FormData(event.currentTarget)
    const deliveryAddress = addressValues(fields)
    const before = JSON.stringify(lines)
    const input = { lines, address: deliveryAddress, coupon: coupon.code, method, instructions: fields.get('instructions').trim(), expectedTotal: quote.data.totals.total }
    const encoded = JSON.stringify(input)
    setBusy(true); setError('')
    try {
      if (fields.get('saveAddress') && !address && !savedThisCheckout.current.has(JSON.stringify(deliveryAddress))) {
        await post('/account/addresses', deliveryAddress)
        savedThisCheckout.current.add(JSON.stringify(deliveryAddress))
        saved.reload()
      }
      let checkoutAttempt
      try { checkoutAttempt = JSON.parse(sessionStorage.getItem(attemptKey)) } catch { /* Start a new attempt. */ }
      const key = checkoutAttempt?.payload === encoded ? checkoutAttempt.key : crypto.randomUUID()
      sessionStorage.setItem(attemptKey, JSON.stringify({ payload: encoded, key }))
      const result = await post('/orders/checkout', { ...input, key })
      if (result.completed) return success(result.order, before)
      setSim({ id: result.order._id, before })
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }
  async function simulate(result) {
    setBusy(true)
    try { success(await post('/orders/' + sim.id + '/verify', { result }), sim.before) }
    catch (error) { setError(message(error)) }
    finally { setBusy(false); setSim(null) }
  }
  if (!lines.length) return <div className="wrap inside"><Empty title="Your cart is empty" text="Add a dish before checking out." /></div>
  return <div className="wrap inside">
    <div className="page-title"><Link className="back-link" to="/cart">Back to cart</Link><h1>Checkout</h1><p>Confirm your address and choose how you’d like to pay.</p></div>
    <form className="checkout-grid" onSubmit={checkout}>
      <div className="form-stack">
        <Panel title="Delivery address">
          {saved.error && <ErrorBox retry={saved.reload}>{saved.error}</ErrorBox>}
          {saved.data?.length > 0 && <Field label="Saved address"><select value={selected} onChange={(event) => setSelected(event.target.value)}><option value="">Enter a new address</option>{saved.data.map((value) => <option key={value._id} value={value._id}>{value.label} · {value.house}, {value.street}</option>)}</select></Field>}
          <AddressFields key={selected} value={address} user={user} />
          {!address && <label className="check-row"><input name="saveAddress" type="checkbox" />Save this address to my account</label>}
          <Field label="Delivery instructions (optional)"><textarea name="instructions" rows={2} maxLength={250} placeholder="Gate, floor or a helpful landmark" /></Field>
        </Panel>
        <Panel title="Payment method">
          <div className="payment-options">
            <label className={method === 'cod' ? 'chosen' : ''}><input type="radio" name="method" value="cod" checked={method === 'cod'} onChange={() => setMethod('cod')} /><Banknote size={22} /><span><strong>Cash on Delivery</strong><small>Pay when your order arrives.</small></span></label>
            {config.data?.payment === 'simulated' && <label className={method !== 'cod' ? 'chosen' : ''}><input type="radio" name="method" value={config.data.payment} checked={method === config.data.payment} onChange={() => setMethod(config.data.payment)} /><CreditCard size={22} /><span><strong>Simulated online payment</strong><small>For local testing. No money moves.</small></span></label>}
          </div>
        </Panel>
      </div>
      <Panel title="Order summary" className="checkout-summary">
        <CouponInput coupon={coupon} />
        {quote.loading && <p role="status">Checking your total…</p>}
        {quote.error && <ErrorBox>{quote.error}</ErrorBox>}{error && <ErrorBox>{error}</ErrorBox>}
        {quote.data?.unavailable.length > 0 && <ErrorBox>Remove unavailable dishes in your cart before checking out.</ErrorBox>}
        {quote.data?.lines.map((line) => <div className="order-summary-line" key={lineKey({ ...line, options: line.options.map((option) => option.name) })}><span>{line.quantity} × {line.name}</span><strong>{money(line.quantity * (line.price + line.options.reduce((value, option) => value + option.price, 0)))}</strong></div>)}
        {quote.data && <><Totals totals={quote.data.totals} /><p className="eta"><Clock3 size={17} /> Estimated delivery: {quote.data.totals.eta} min</p></>}
        <button className="button primary full" disabled={busy || !!sim || quote.loading || !quote.data || !!quote.data.unavailable.length}>{busy ? 'Processing…' : 'Place order'}</button>
      </Panel>
    </form>
    {sim && <Modal title="Simulated payment" close={() => { if (!busy) { setSim(null); setError('Simulated payment cancelled.') } }}><p>Choose a test outcome. No payment will be collected.</p><div className="button-row">
      <button className="button primary" disabled={busy} onClick={() => simulate('success')}>Simulate success</button><button className="button outline" disabled={busy} onClick={() => simulate('failure')}>Simulate failure</button><button className="button outline" disabled={busy} onClick={() => simulate('cancelled')}>Cancel payment</button>
    </div></Modal>}
  </div>
}
