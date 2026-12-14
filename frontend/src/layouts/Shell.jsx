import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { ArrowUp, Bell, ChevronDown, Heart, House, MapPin, Menu as MenuIcon, Moon, Search, ShoppingBag, Sun, UserRound, Utensils, Zap } from 'lucide-react'
import { actions } from '../redux/store'
import { Field, Modal, Toasts } from '../components/ui'

export function Brand() {
  return <Link className="brand" to="/" aria-label="QuickBite home"><span className="brand-mark"><Zap fill="currentColor" size={20} /></span>Quick<span>Bite</span></Link>
}
export default function Shell() {
  const [locOpen, setLocOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [q, setQ] = useState('')
  const [top, setTop] = useState(false)
  const user = useSelector((state) => state.user)
  const lines = useSelector((state) => state.lines)
  const theme = useSelector((state) => state.theme)
  const location = useSelector((state) => state.location)
  const count = lines.reduce((total, line) => total + line.quantity, 0)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const route = useLocation()
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    const scroll = () => setTop(window.scrollY > 620)
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    setMobileOpen(false)
    setSearchOpen(false)
  }, [route.pathname])
  useEffect(() => {
    if (!route.hash) return
    const id = setTimeout(() => document.getElementById(route.hash.slice(1))?.scrollIntoView(), 100)
    return () => clearTimeout(id)
  }, [route.hash])
  function submit(event) {
    event.preventDefault()
    setSearchOpen(false)
    navigate('/menu' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : ''))
  }
  return <>
    <a className="skip-link" href="#content">Skip to content</a>
    <header className="header">
      <div className="wrap header-inner">
        <Brand />
        <button className="location-button" onClick={() => setLocOpen(true)}><MapPin size={21} /><span><small>Deliver to</small><strong>{location}</strong></span><ChevronDown size={15} /></button>
        <nav className={'main-nav ' + (mobileOpen ? 'nav-open' : '')} aria-label="Main navigation">
          <NavLink to="/" end>Home</NavLink><NavLink to="/menu">Menu</NavLink><NavLink to="/restaurants">Restaurants</NavLink><NavLink to="/offers">Offers</NavLink>
          {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="nav-actions">
          <button className="icon-button clean" title="Search menu" aria-label="Search menu" onClick={() => setSearchOpen(!searchOpen)}><Search size={21} /></button>
          <button className="icon-button clean theme-toggle" title="Switch colour theme" aria-label="Switch colour theme" onClick={() => dispatch(actions.theme(theme === 'dark' ? 'light' : 'dark'))}>{theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
          <Link className="icon-button clean account-icon" to={user ? '/account' : '/login'} title={user ? 'Your account' : 'Sign in'} aria-label={user ? 'Your account' : 'Sign in'}><UserRound size={21} /></Link>
          <Link className="button cart-button" to="/cart"><ShoppingBag size={18} /><span>Cart</span><strong>{count}</strong></Link>
          <button className="icon-button mobile-toggle" aria-label="Toggle navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><MenuIcon size={21} /></button>
        </div>
        {searchOpen && <form className="nav-search" onSubmit={submit}><Search size={18} /><input autoFocus value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search dishes or kitchens" aria-label="Search dishes or kitchens" /><button className="button primary">Search</button></form>}
      </div>
    </header>
    <main id="content"><Outlet /></main>
    <footer className="footer">
      <div className="wrap footer-grid">
        <div><Brand /><p>Good food from neighbourhood kitchens, delivered to your door.</p></div>
        <div><strong>Discover</strong><Link to="/menu">Explore menu</Link><Link to="/restaurants">Restaurants</Link><Link to="/offers">Offers</Link></div>
        <div><strong>QuickBite</strong><Link to="/about">About us</Link><Link to="/support">Customer support</Link><Link to="/support#faq">FAQs</Link></div>
        <div><strong>Information</strong><Link to="/privacy">Privacy policy</Link><Link to="/terms">Terms and conditions</Link><Link to="/account/notifications"><Bell size={15} /> Notifications</Link></div>
      </div>
      <div className="wrap footer-end"><span>© {new Date().getFullYear()} QuickBite</span><span>Made for food lovers in Bengaluru</span></div>
    </footer>
    <nav className="mobile-bar" aria-label="Mobile navigation">
      <NavLink to="/" end><House size={20} />Home</NavLink><NavLink to="/menu"><Utensils size={20} />Menu</NavLink>
      <NavLink to="/account/wishlist"><Heart size={20} />Saved</NavLink><NavLink to="/cart"><ShoppingBag size={20} />Cart ({count})</NavLink>
    </nav>
    {top && <button className="icon-button back-top" title="Back to top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><ArrowUp size={21} /></button>}
    {locOpen && <Modal title="Delivery location" close={() => setLocOpen(false)}><form className="form-stack" onSubmit={(event) => {
      event.preventDefault()
      const area = new FormData(event.currentTarget).get('location').trim()
      if (area) dispatch(actions.location(area))
      setLocOpen(false)
    }}><Field label="Area and city"><input name="location" required maxLength={80} defaultValue={location} /></Field><p className="muted">You’ll enter your full address at checkout.</p><button className="button primary">Save location</button></form></Modal>}
    <Toasts />
  </>
}
