import { configureStore, createSlice } from '@reduxjs/toolkit'
import { get, message, post, put } from '../services/api'

const guestKey = 'quickbite.guestCart'
const accountKey = (owner) => 'quickbite.cart.' + owner
const stored = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}
export const lineKey = ({ food, options = [] }) => JSON.stringify([food, [...options].sort()])
const clean = (lines) => Array.isArray(lines) ? lines.filter((line) => line && /^[a-f0-9]{24}$/i.test(line.food)
  && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 20 && Array.isArray(line.options)).slice(0, 35) : []
const merge = (remote, guest) => {
  const lines = new Map(clean(remote).map((line) => [lineKey(line), line]))
  for (const line of clean(guest)) {
    const key = lineKey(line)
    lines.set(key, { ...line, quantity: Math.min(20, line.quantity + (lines.get(key)?.quantity || 0)) })
  }
  return [...lines.values()].slice(0, 35)
}
const accountCart = (owner) => {
  const cached = stored(accountKey(owner), null)
  if (Array.isArray(cached)) return { lines: clean(cached), pending: false, legacy: true }
  return { lines: clean(cached?.lines), pending: cached?.pending === true, legacy: false }
}

const app = createSlice({
  name: 'app',
  initialState: { user: null, ready: false, cartOwner: null, lines: clean(stored(guestKey, [])), wishlist: [], theme: stored('quickbite.theme', 'light'), location: stored('quickbite.location', 'Indiranagar, Bengaluru'), toasts: [] },
  reducers: {
    hydrate(state, { payload }) {
      state.user = payload.user
      state.cartOwner = payload.user?.id || null
      state.lines = payload.lines
      state.wishlist = payload.wishlist
      state.ready = true
    },
    updateUser(state, { payload }) { state.user = payload },
    add(state, { payload }) {
      const key = lineKey(payload)
      const existing = state.lines.find((line) => lineKey(line) === key)
      if (existing) existing.quantity = Math.min(20, existing.quantity + payload.quantity)
      else if (state.lines.length < 35) state.lines.push({ ...payload, options: [...payload.options].sort() })
    },
    quantity(state, { payload }) {
      const index = state.lines.findIndex((line) => lineKey(line) === payload.key)
      if (index < 0) return
      if (payload.quantity <= 0) state.lines.splice(index, 1)
      else state.lines[index].quantity = Math.min(20, payload.quantity)
    },
    replaceCart(state, { payload }) { state.lines = clean(payload) },
    saved(state, { payload }) {
      state.wishlist = state.wishlist.filter((id) => id !== payload.id)
      if (payload.saved) state.wishlist.push(payload.id)
    },
    theme(state, { payload }) { state.theme = payload },
    location(state, { payload }) { state.location = payload },
    toast(state, { payload }) { state.toasts.push(payload) },
    dismiss(state, { payload }) { state.toasts = state.toasts.filter((value) => value.id !== payload) },
  },
})
export const actions = app.actions
let queue = Promise.resolve()
let pending
let dirty = false

function enqueueCartSync(owner, getState, dispatch, deviceSaved = true) {
  queue = queue.then(async () => {
    if (getState().cartOwner !== owner || !dirty) return
    const { lines } = getState()
    const isCurrent = () => getState().cartOwner === owner && getState().lines === lines
    try {
      await put('/account/cart', { lines })
      if (isCurrent()) {
        dirty = false
        save(accountKey(owner), { lines, pending: false })
      }
    } catch (error) {
      if (isCurrent()) {
        const detail = error.response?.status === 401 ? 'Sign in again to sync it to your account.' :
          error.response?.status && error.response.status < 500 ? message(error) :
            'QuickBite could not reach the account cart. It will retry when you reconnect.'
        dispatch(notify((deviceSaved ? 'Cart saved on this device. ' : 'Cart could not be saved. ') + detail, 'error'))
      }
    }
  })
  return queue
}

const syncCart = ({ getState, dispatch }) => (next) => (action) => {
  const previous = getState().lines
  const result = next(action)
  const state = getState()
  if ([actions.add.type, actions.quantity.type, actions.replaceCart.type].includes(action.type) && previous !== state.lines) {
    if (state.cartOwner) {
      dirty = true
      const owner = state.cartOwner
      const deviceSaved = save(accountKey(owner), { lines: state.lines, pending: true })
      clearTimeout(pending)
      pending = setTimeout(() => { void enqueueCartSync(owner, getState, dispatch, deviceSaved) }, 180)
    } else save(guestKey, state.lines)
  }
  if (action.type === actions.theme.type) save('quickbite.theme', state.theme)
  if (action.type === actions.location.type) save('quickbite.location', state.location)
  return result
}
export const store = configureStore({ reducer: app.reducer, middleware: (defaults) => defaults().concat(syncCart) })

export function retryCartSync() {
  const { cartOwner } = store.getState()
  if (cartOwner && dirty) {
    clearTimeout(pending)
    void enqueueCartSync(cartOwner, store.getState, store.dispatch, accountCart(cartOwner).pending)
  }
}
export function notify(text, kind = 'success') {
  return (dispatch) => {
    const id = crypto.randomUUID()
    dispatch(actions.toast({ id, text, kind }))
    setTimeout(() => dispatch(actions.dismiss(id)), 4200)
  }
}
export async function activate(user) {
  clearTimeout(pending)
  if (!user) {
    dirty = false
    store.dispatch(actions.hydrate({ user: null, lines: clean(stored(guestKey, [])), wishlist: [] }))
    return
  }
  const [remote, wishlist] = await Promise.allSettled([get('/account/cart'), get('/account/wishlist')])
  const local = accountCart(user.id)
  const guest = clean(stored(guestKey, []))
  const recoverLegacy = local.legacy && local.lines.length > 0 && remote.status === 'fulfilled' && remote.value.length === 0
  const lines = merge(local.pending || recoverLegacy || remote.status === 'rejected' ? local.lines : remote.value, guest)
  dirty = Boolean(local.pending || recoverLegacy || guest.length)
  const deviceSaved = save(accountKey(user.id), { lines, pending: dirty || remote.status === 'rejected' && local.legacy })
  store.dispatch(actions.hydrate({ user, lines, wishlist: wishlist.status === 'fulfilled' ? wishlist.value.map((dish) => dish._id) : [] }))
  if (guest.length && deviceSaved) save(guestKey, [])
  if (dirty) {
    const synced = enqueueCartSync(user.id, store.getState, store.dispatch, deviceSaved)
    if (guest.length && !deviceSaved) {
      void synced.then(() => { if (!dirty) save(guestKey, []) })
    }
  }
}
export async function signOut() {
  clearTimeout(pending)
  const { cartOwner } = store.getState()
  if (cartOwner && dirty) {
    await enqueueCartSync(cartOwner, store.getState, store.dispatch, accountCart(cartOwner).pending)
  }
  await post('/auth/logout')
  await activate(null)
}
