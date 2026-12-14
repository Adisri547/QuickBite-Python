import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { Field, Empty, ErrorBox, Panel } from '../components/ui'
import { message, post } from '../services/api'

const faq = [
  ['Can I order from multiple restaurants?', 'Yes. Delivery is ₹35 per kitchen and your estimate uses the longest preparation time in the order.'],
  ['When can I cancel an order?', 'You can cancel a Cash on Delivery or simulated-payment order while it is placed or confirmed. Once preparation begins, contact support. For a Razorpay test order, use support to resolve payment and cancellation questions.'],
  ['Why doesn’t tracking show a map?', 'QuickBite shows status updates from the kitchen and admin. The local demonstration does not receive GPS positions from drivers.'],
  ['Which payment methods are available?', 'Cash on Delivery is always available. The local simulator has success, failure and cancellation outcomes. With Razorpay test credentials, Checkout displays the test UPI and card methods available for the account.'],
  ['How do I use a coupon?', 'Enter a code in the cart or at checkout. Each coupon has a minimum food subtotal and may have a savings cap or expiration date. You can apply one code per order.'],
]
export function Support() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')
  return <div className="wrap inside"><div className="page-title"><h1>QuickBite support</h1><p>Get help with your account, payment, or delivery.</p></div>
    <div className="checkout-grid">
      <Panel title="Frequently asked questions"><div className="faq" id="faq">{faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></Panel>
      <Panel title="Contact support"><form className="form-stack" onSubmit={async (event) => {
        event.preventDefault(); setBusy(true); setError(''); setSent('')
        const form = event.currentTarget
        try { const result = await post('/catalog/contact', Object.fromEntries(new FormData(form))); setSent(result.id); form.reset() }
        catch (error) { setError(message(error)) } finally { setBusy(false) }
      }}>
        <Field label="Full name"><input required name="name" minLength={2} maxLength={70} /></Field>
        <Field label="Email address"><input required type="email" name="email" maxLength={254} /></Field>
        <Field label="Subject"><input required name="subject" minLength={3} maxLength={120} /></Field>
        <Field label="Message"><textarea required name="message" minLength={12} maxLength={1800} rows={5} placeholder="Include your order number if it helps us find your order." /></Field>
        {error && <ErrorBox>{error}</ErrorBox>}{sent && <p className="success-box" role="status">Message received. Your support reference is {sent}.</p>}
        <button className="button primary" disabled={busy}><MessageCircle size={17} />{busy ? 'Sending…' : 'Send message'}</button>
      </form></Panel>
    </div>
  </div>
}
const content = {
  about: ['About QuickBite', [
    ['A better way to find your next meal', 'QuickBite brings a sample of Bengaluru’s neighbourhood food culture together. Browse menus from local-style kitchens, discover new dishes and follow each step of your order.'],
    ['Built for local demonstration', 'The kitchens, menus and delivery experience in this installation are demonstrations. Order status changes through the QuickBite dashboard.'],
  ]],
  privacy: ['Privacy policy', [
    ['Account and delivery data', 'This installation stores the name, email, contact number, saved addresses, orders, reviews and support messages you provide. It uses account data to sign you in, prepare receipts and show order status.'],
    ['Storage and payments', 'QuickBite uses an HTTP-only session cookie and browser storage for your local preferences and cart. QuickBite stores your order and payment status. Simulated checkout uses sample payment outcomes.'],
    ['Account data requests', 'Use the support form to request access, corrections or deletion. You can update your name, phone and saved addresses from your account.'],
  ]],
  terms: ['Terms and conditions', [
    ['Local demonstration', 'This installation is intended for testing. Restaurant listings represent sample kitchens. Orders do not trigger a real delivery. Simulated payments do not transfer money.'],
    ['Prices, delivery and cancellation', 'Prices are listed in Indian rupees. The checkout summary includes applicable discounts, taxes and delivery charges. Cash on Delivery and simulated orders can be cancelled before preparation begins.'],
    ['Reviews and support', 'Write reviews about dishes you ordered and avoid including personal information. Send account, order and payment questions through the support form.'],
  ]],
}
export function Info({ kind }) {
  const [title, sections] = content[kind]
  return <div className="wrap inside"><div className="page-title"><h1>{title}</h1></div><div className="panel article">{sections.map(([heading, text]) => <section key={heading}><h2>{heading}</h2><p>{text}</p></section>)}<Link to={kind === 'about' ? '/menu' : '/support'} className="button primary">{kind === 'about' ? 'Explore the menu' : 'Contact support'}</Link></div></div>
}
export function NotFound() {
  return <div className="wrap inside"><Empty title="Page not found" text="That page may have moved or the address may be incorrect." to="/" action="Go to homepage" /></div>
}
