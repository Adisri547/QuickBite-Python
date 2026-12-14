import { useEffect, useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Check, X, Utensils } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useDispatch, useSelector } from 'react-redux'
import { actions } from '../redux/store'
import { money } from '../utils/format'

export function Panel({ title, subtitle, action, children, className = '' }) {
  return <section className={'panel ' + className}><div className="section-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>
}
export function Empty({ title = 'Nothing here yet', text, action = 'Explore the menu', to = '/menu', icon: Icon = Utensils }) {
  return <div className="state-card"><span className="state-icon"><Icon size={27} /></span><h2>{title}</h2>{text && <p>{text}</p>}{to && <Link className="button primary" to={to}>{action}</Link>}</div>
}
export function ErrorBox({ children, retry }) {
  return <div className="error-box" role="alert"><AlertCircle size={18} /><span>{children}</span>{retry && <button type="button" className="text-button" onClick={retry}>Retry</button>}</div>
}
export function Skeleton({ count = 4 }) {
  return <div className="food-grid" aria-label="Loading" aria-busy="true">{Array.from({ length: count }, (_, i) => <div className="skeleton" key={i}><div /><i /><i /></div>)}</div>
}
export function Resource({ resource, children, count }) {
  if (resource.loading && !resource.data) return <Skeleton count={count} />
  if (resource.error) return <ErrorBox retry={resource.reload}>{resource.error}</ErrorBox>
  return resource.data ? children(resource.data) : null
}
export function Toasts() {
  const toasts = useSelector((state) => state.toasts)
  const dispatch = useDispatch()
  return <div className="toasts" aria-live="polite"><AnimatePresence>{toasts.map(({ id, text, kind }) =>
    <motion.div className={'toast ' + kind} key={id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 18 }}>
      {kind === 'error' ? <AlertCircle size={19} /> : <Check size={19} />}<span>{text}</span>
      <button className="icon-button clean" aria-label="Dismiss message" onClick={() => dispatch(actions.dismiss(id))}><X size={16} /></button>
    </motion.div>)}</AnimatePresence></div>
}
export function Modal({ title, close, children }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className="modal" aria-labelledby={titleId} ref={ref} onCancel={(event) => { event.preventDefault(); close() }} onClick={(event) => { if (event.currentTarget === event.target) close() }}>
    <div className="section-head"><h2 id={titleId}>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}><X size={20} /></button></div>
    {children}
  </dialog>
}
export function Price({ price, original }) {
  return <span className="price"><strong>{money(price)}</strong>{original > price && <del>{money(original)}</del>}</span>
}
export function Totals({ totals }) {
  return <dl className="totals">
    <div><dt>Food subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
    <div><dt>Delivery</dt><dd>{money(totals.delivery)}</dd></div>
    <div><dt>Taxes</dt><dd>{money(totals.taxes)}</dd></div>
    {totals.discount > 0 && <div className="saving"><dt>Coupon savings</dt><dd>−{money(totals.discount)}</dd></div>}
    <div className="grand"><dt>Total</dt><dd>{money(totals.total)}</dd></div>
  </dl>
}
export function Field({ label, children, wide = false }) {
  return <label className={'field' + (wide ? ' wide' : '')}><span>{label}</span>{children}</label>
}
