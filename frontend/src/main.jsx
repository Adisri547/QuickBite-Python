import { lazy, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider, useSelector } from 'react-redux'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import '@fontsource-variable/manrope'
import '@fontsource-variable/dm-sans'
import { Empty, Skeleton } from './components/ui'
import Shell from './layouts/Shell'
import Home from './pages/Home'
import { Dish, Menu, Offers, Restaurant, Restaurants } from './pages/Catalog'
import Auth from './pages/Auth'
import { CartPage, Checkout } from './pages/Checkout'
import { AccountLayout, Addresses, Notifications, OrderDetail, Orders, Profile, SettingsPage, Wishlist } from './pages/Account'
import { Info, NotFound, Support } from './pages/Info'
import { activate, retryCartSync, store } from './redux/store'
import { get } from './services/api'
import './styles.css'
import './pages.css'

const AdminLayout = lazy(() => import('./pages/Admin'))
const AdminOverview = lazy(() => import('./pages/Admin').then(({ AdminOverview }) => ({ default: AdminOverview })))
const AdminSection = lazy(() => import('./pages/Admin').then(({ AdminSection }) => ({ default: AdminSection })))

function Guard({ admin = false }) {
  const user = useSelector((state) => state.user)
  const ready = useSelector((state) => state.ready)
  const location = useLocation()
  if (!ready) return <div className="wrap inside"><Skeleton count={2} /></div>
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  if (admin && user.role !== 'admin') return <div className="wrap inside"><Empty title="Administrator access required" text="This dashboard is available to administrator accounts." action="My account" to="/account" /></div>
  return <Outlet />
}

function App() {
  useEffect(() => {
    void get('/auth/session').then(activate, () => activate(null))
    window.addEventListener('online', retryCartSync)
    return () => window.removeEventListener('online', retryCartSync)
  }, [])
  return <Routes><Route element={<Shell />}>
    <Route index element={<Home />} />
    <Route path="menu" element={<Menu />} /><Route path="food/:slug" element={<Dish />} />
    <Route path="restaurants" element={<Restaurants />} /><Route path="restaurants/:slug" element={<Restaurant />} />
    <Route path="offers" element={<Offers />} /><Route path="cart" element={<CartPage />} />
    {['login', 'signup', 'forgot-password', 'reset-password'].map((mode) => <Route key={mode} path={mode} element={<Auth key={mode} mode={mode} />} />)}
    <Route element={<Guard />}>
      <Route path="checkout" element={<Checkout />} /><Route path="orders/:id" element={<OrderDetail />} />
      <Route path="account" element={<AccountLayout />}>
        <Route index element={<Profile />} /><Route path="orders" element={<Orders />} /><Route path="addresses" element={<Addresses />} />
        <Route path="wishlist" element={<Wishlist />} /><Route path="notifications" element={<Notifications />} />
        <Route path="payments" element={<Orders payment />} /><Route path="settings" element={<SettingsPage />} />
      </Route>
    </Route>
    <Route element={<Guard admin />}>
      <Route path="admin" element={<Suspense fallback={<div className="wrap inside"><Skeleton /></div>}><AdminLayout /></Suspense>}>
        <Route index element={<AdminOverview />} /><Route path=":section" element={<AdminSection />} />
      </Route>
    </Route>
    <Route path="support" element={<Support />} />
    {['about', 'privacy', 'terms'].map((kind) => <Route key={kind} path={kind} element={<Info kind={kind} />} />)}
    <Route path="*" element={<NotFound />} />
  </Route></Routes>
}
createRoot(document.getElementById('root')).render(<Provider store={store}><BrowserRouter><App /></BrowserRouter></Provider>)
