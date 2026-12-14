import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Clock3, Heart, Minus, Plus, Star } from 'lucide-react'
import { actions, lineKey, notify } from '../redux/store'
import { asset, message, put } from '../services/api'
import { Price } from './ui'

export function Dietary({ veg }) {
  return <span className={'dietary ' + (veg ? 'veg' : 'nonveg')} title={veg ? 'Vegetarian' : 'Non-vegetarian'} aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}><span /></span>
}
export function Favourite({ food }) {
  const user = useSelector((state) => state.user)
  const wishlist = useSelector((state) => state.wishlist)
  const saved = wishlist.includes(food._id)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  return <button className={'icon-button favourite ' + (saved ? 'selected' : '')} aria-label={(saved ? 'Remove from' : 'Add to') + ' wishlist'} aria-pressed={saved} onClick={async () => {
    if (!user) return navigate('/login', { state: { from: location.pathname + location.search } })
    dispatch(actions.saved({ id: food._id, saved: !saved }))
    try {
      await put('/account/wishlist/' + food._id, { saved: !saved })
      dispatch(notify(saved ? 'Removed from your wishlist.' : 'Saved to your wishlist.'))
    } catch (error) {
      dispatch(actions.saved({ id: food._id, saved }))
      dispatch(notify(message(error), 'error'))
    }
  }}><Heart size={18} fill={saved ? 'currentColor' : 'none'} /></button>
}
export function Quantity({ quantity, change, label = 'Quantity' }) {
  return <div className="quantity" role="group" aria-label={label}>
    <button type="button" aria-label="Decrease quantity" onClick={() => change(quantity - 1)} disabled={quantity <= 0}><Minus size={15} /></button>
    <span aria-live="polite">{quantity}</span><button type="button" aria-label="Increase quantity" onClick={() => change(quantity + 1)} disabled={quantity >= 20}><Plus size={15} /></button>
  </div>
}
export function FoodCard({ food }) {
  const dispatch = useDispatch()
  const lines = useSelector((state) => state.lines)
  const ready = useSelector((state) => state.ready)
  const key = lineKey({ food: food._id, options: [] })
  const quantity = lines.find((line) => lineKey(line) === key)?.quantity || 0
  const discount = food.originalPrice > 0 ? Math.round((1 - food.price / food.originalPrice) * 100) : 0
  const inactive = !food.available || !food.restaurant?.active
  return <article className="food-card">
    <div className="food-visual">
      <Link to={'/food/' + food.slug}><img src={asset(food.image)} alt={food.name} loading="lazy" /></Link>
      {discount > 0 && <span className="deal-tag">{discount}% OFF</span>}<Favourite food={food} />
    </div>
    <div className="food-body">
      <div className="food-meta"><span><Dietary veg={food.veg} />{food.restaurant?.name}</span><span className="rating"><Star size={13} fill="currentColor" />{food.rating.toFixed(1)}</span></div>
      <Link className="food-name" to={'/food/' + food.slug}>{food.name}</Link>
      <p>{food.description}</p>
      <div className="food-time"><Clock3 size={14} />{food.restaurant?.eta || '—'} min</div>
      <div className="card-bottom"><Price price={food.price} original={food.originalPrice} />
        {inactive ? <span className="muted">Sold out</span> : quantity > 0
          ? <Quantity label={food.name + ' in cart'} quantity={quantity} change={(value) => dispatch(actions.quantity({ key, quantity: value }))} />
          : <button className="button add-button" disabled={!ready} onClick={() => {
            if (lines.length >= 35) return dispatch(notify('Your cart holds up to 35 different selections.', 'error'))
            dispatch(actions.add({ food: food._id, quantity: 1, options: [] }))
            dispatch(notify(food.name + ' added to cart.'))
          }} aria-label={'Add ' + food.name}><Plus size={17} /> Add</button>}
      </div>
    </div>
  </article>
}
export function RestaurantCard({ restaurant }) {
  return <Link className="restaurant-card" to={'/restaurants/' + restaurant.slug}>
    <img src={asset(restaurant.image)} alt="" loading="lazy" />
    <div><div className="section-head"><strong>{restaurant.name}</strong><span className="rating"><Star size={14} fill="currentColor" />{restaurant.rating.toFixed(1)}</span></div>
      <span className="muted">{restaurant.area} · {restaurant.eta} min</span>
    </div>
  </Link>
}
export function CategoryCard({ category }) {
  return <Link className="category-card" to={'/menu?category=' + category.slug}><span><img src={asset(category.image)} alt="" loading="lazy" /></span><strong>{category.name}</strong></Link>
}
