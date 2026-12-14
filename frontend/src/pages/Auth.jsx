import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, Zap } from 'lucide-react'
import { ErrorBox, Field } from '../components/ui'
import { activate } from '../redux/store'
import { message, post } from '../services/api'

export function Password({ name = 'password', autoComplete = 'current-password', label = 'Password' }) {
  const [show, setShow] = useState(false)
  return <Field label={label}><div className="password"><input type={show ? 'text' : 'password'} name={name} autoComplete={autoComplete} required minLength={8} maxLength={72} /><button type="button" className="icon-button clean" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></Field>
}
const titles = { login: ['Welcome back', 'Sign in to order from your favourite kitchens.'], signup: ['Join QuickBite', 'Create an account to save favourites and track orders.'], 'forgot-password': ['Forgot your password?', 'Enter the email address on your account.'], 'reset-password': ['Set a new password', 'Choose a password with at least eight characters.'] }
export default function Auth({ mode }) {
  const navigate = useNavigate()
  const route = useLocation()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [title, subtitle] = titles[mode]
  const from = route.state?.from
  const state = typeof from === 'string' && /^\/(?!\/)/.test(from) ? { from } : undefined
  const credential = ['login', 'signup'].includes(mode)
  const invalidToken = mode === 'reset-password' && !/^[a-f\d]{64}$/.test(params.get('token') || '')
  async function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    if (mode === 'reset-password') data.token = params.get('token')
    setBusy(true); setError(''); setNotice('')
    try {
      const result = await post('/auth/' + mode, data)
      if (credential) {
        await activate(result)
        navigate(state?.from || (result.role === 'admin' ? '/admin' : '/account'), { replace: true })
      } else if (mode === 'forgot-password') setNotice(result.message)
      else setNotice('Password updated. You can now sign in.')
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }
  return <div className="wrap inside auth-layout">
    <aside className="auth-photo"><img src="/food/hero.jpg" alt="" /><div><span className="brand-mark"><Zap size={20} fill="currentColor" /></span><strong>Make time for<br />a good bite.</strong></div></aside>
    <section className="panel auth-card"><h1>{title}</h1><p>{subtitle}</p>
      {error && <ErrorBox>{error}</ErrorBox>}{notice && <p className="success-box" role="status">{notice}</p>}
      {invalidToken ? <ErrorBox>Use the password reset link from your email.</ErrorBox> : <form className="form-stack" onSubmit={submit}>
        {mode === 'signup' && <Field label="Full name"><input name="name" autoComplete="name" required minLength={2} maxLength={70} /></Field>}
        {mode !== 'reset-password' && <Field label="Email address"><input name="email" type="email" autoComplete="email" required maxLength={254} /></Field>}
        {mode !== 'forgot-password' && <Password autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />}
        {mode === 'login' && <Link className="text-button align-end" to="/forgot-password">Forgot password?</Link>}
        <button className="button primary" disabled={busy}>{busy ? 'Please wait…' : { login: 'Sign in', signup: 'Create account', 'forgot-password': 'Send reset link', 'reset-password': 'Update password' }[mode]}</button>
      </form>}
      {mode === 'login' ? <p>New to QuickBite? <Link className="text-button" to="/signup" state={state}>Create an account</Link></p>
        : <p><Link className="text-button" to="/login" state={state}>{mode === 'signup' ? 'Already registered? Sign in' : 'Back to sign in'}</Link></p>}
    </section>
  </div>
}
