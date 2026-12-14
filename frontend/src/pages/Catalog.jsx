import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Clock3, MapPin, Search, SlidersHorizontal, Star, Tag } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { Dietary, Favourite, FoodCard, Quantity, RestaurantCard } from '../components/Food'
import { Empty, Price, Resource } from '../components/ui'
import { useResource } from '../hooks/useResource'
import { actions, lineKey, notify } from '../redux/store'
import { asset } from '../services/api'
import { date, money } from '../utils/format'

export function Menu({ restaurant }) {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const categories = useResource('/catalog/categories')
  const values = ['q', 'category', 'vegetarian', 'maxPrice', 'minRating', 'maxEta', 'sort', 'group', 'page']
  const apiQuery = new URLSearchParams([...params.entries()].filter(([name]) => values.includes(name)))
  if (restaurant) apiQuery.set('restaurant', restaurant.slug)
  apiQuery.set('limit', '24')
  const foods = useResource('/catalog/foods?' + apiQuery.toString())
  const group = params.get('group')
  const title = restaurant ? 'Menu' : { featured: 'Trending dishes', bestseller: 'Bestsellers', offers: 'Deals on dishes' }[group] || 'Explore the menu'
  useEffect(() => setQuery(params.get('q') || ''), [params])
  function update(key, value) {
    setParams((current) => {
      if (value) current.set(key, value)
      else current.delete(key)
      if (key !== 'page') current.delete('page')
      return current
    })
  }
  return <div className={restaurant ? 'catalog-inner' : 'wrap inside'}>
    <div className="page-title"><h1>{title}</h1>{!restaurant && <p>Find your favourites or try something new from a kitchen nearby.</p>}</div>
    <div className="filter-panel">
      <form className="filter-search" onSubmit={(event) => { event.preventDefault(); update('q', query.trim()) }}><Search size={20} /><input aria-label="Search menu" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a dish, cuisine or kitchen" /><button className="button primary">Search</button></form>
      <div className="filter-row">
        <SlidersHorizontal size={19} aria-hidden="true" />
        <select aria-label="Category" value={params.get('category') || ''} onChange={(event) => update('category', event.target.value)}><option value="">All categories</option>{categories.data?.map((value) => <option value={value.slug} key={value._id}>{value.name}</option>)}</select>
        <select aria-label="Dietary filter" value={params.get('vegetarian') || ''} onChange={(event) => update('vegetarian', event.target.value)}><option value="">All dishes</option><option value="true">Vegetarian</option><option value="false">Non-vegetarian</option></select>
        <select aria-label="Maximum price" value={params.get('maxPrice') || ''} onChange={(event) => update('maxPrice', event.target.value)}><option value="">Any price</option><option value="200">Up to ₹200</option><option value="300">Up to ₹300</option><option value="400">Up to ₹400</option></select>
        <select aria-label="Minimum rating" value={params.get('minRating') || ''} onChange={(event) => update('minRating', event.target.value)}><option value="">Any rating</option><option value="4.5">4.5+ rating</option><option value="4.7">4.7+ rating</option></select>
        <select aria-label="Maximum delivery time" value={params.get('maxEta') || ''} onChange={(event) => update('maxEta', event.target.value)}><option value="">Any delivery time</option><option value="25">Within 25 min</option><option value="30">Within 30 min</option><option value="40">Within 40 min</option></select>
        <select aria-label="Sort dishes" value={params.get('sort') || ''} onChange={(event) => update('sort', event.target.value)}><option value="">Recommended</option><option value="price">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="rating">Top rated</option><option value="delivery">Fastest delivery</option></select>
        {params.size > 0 && <button className="text-button" onClick={() => { setQuery(''); setParams({}) }}>Reset</button>}
      </div>
    </div>
    <Resource resource={foods}>{({ items, count, limit, page }) => items.length ? <>
      <p className="results-count">{count} {count === 1 ? 'dish' : 'dishes'}</p>
      <div className="food-grid">{items.map((food) => <FoodCard food={food} key={food._id} />)}</div>
      {count > limit && <nav className="pagination" aria-label="Menu pages"><button className="button outline" disabled={page <= 1} onClick={() => { update('page', String(page - 1)); window.scrollTo(0, 0) }}>Previous</button><span>Page {page} of {Math.ceil(count / limit)}</span><button className="button outline" disabled={page >= Math.ceil(count / limit)} onClick={() => { update('page', String(page + 1)); window.scrollTo(0, 0) }}>Next</button></nav>}
    </> : <><Empty title="No dishes match" text="Try a different search or remove a filter." to={null} />{params.size > 0 && <button className="button outline" onClick={() => setParams({})}>Clear filters</button>}</>}</Resource>
  </div>
}
export function Restaurants() {
  const resource = useResource('/catalog/restaurants')
  return <div className="wrap inside"><div className="page-title"><h1>Neighbourhood kitchens</h1><p>Browse restaurants and order straight from their menus.</p></div><Resource resource={resource}>{(items) => items.length ? <div className="restaurant-grid">{items.map((restaurant) => <RestaurantCard restaurant={restaurant} key={restaurant._id} />)}</div> : <Empty title="No kitchens are open" />}</Resource></div>
}
export function Restaurant() {
  const { slug } = useParams()
  const resource = useResource('/catalog/restaurants/' + encodeURIComponent(slug))
  return <div className="wrap inside"><Link className="back-link" to="/restaurants">All restaurants</Link><Resource resource={resource}>{(restaurant) => <><div className="restaurant-hero"><img src={asset(restaurant.image)} alt="" /><div><h1>{restaurant.name}</h1><p>{restaurant.description}</p><span><MapPin size={16} />{restaurant.area}</span><span><Clock3 size={16} />{restaurant.eta} min</span><span><Star size={16} />{restaurant.rating.toFixed(1)}</span></div></div><Menu restaurant={restaurant} /></>}</Resource></div>
}
export function Dish() {
  const { slug } = useParams()
  const resource = useResource('/catalog/foods/' + encodeURIComponent(slug))
  return <div className="wrap inside"><Link className="back-link" to="/menu">Back to menu</Link><Resource resource={resource}>{({ food, reviews }) => <DishDetail key={food._id} food={food} reviews={reviews} />}</Resource></div>
}
function DishDetail({ food, reviews }) {
  const [options, setOptions] = useState([])
  const [quantity, setQuantity] = useState(1)
  const dispatch = useDispatch()
  const lines = useSelector((state) => state.lines)
  const ready = useSelector((state) => state.ready)
  const extra = food.options.filter((option) => options.includes(option.name)).reduce((sum, option) => sum + option.price, 0)
  return <>
    <div className="dish-detail">
      <img className="dish-photo" src={asset(food.image)} alt={food.name} />
      <section className="panel"><div className="section-head"><Link to={'/restaurants/' + food.restaurant.slug}><Dietary veg={food.veg} /> {food.restaurant.name}</Link><Favourite food={food} /></div>
        <h1>{food.name}</h1><p>{food.description}</p><div className="dish-meta"><span className="rating"><Star size={15} fill="currentColor" />{food.rating.toFixed(1)}</span><span><Clock3 size={16} />{food.restaurant.eta} min</span><span>{food.veg ? 'Vegetarian' : 'Non-vegetarian'}</span></div>
        <Price price={food.price} original={food.originalPrice} />
        {food.options.length > 0 && <fieldset className="options"><legend>Make it yours</legend>{food.options.map((option) => <label key={option.name}><input type="checkbox" checked={options.includes(option.name)} onChange={(event) => setOptions(event.target.checked ? [...options, option.name] : options.filter((name) => name !== option.name))} />{option.name}<span>{option.price ? '+' + money(option.price) : 'Free'}</span></label>)}</fieldset>}
        <div className="card-bottom"><Quantity quantity={quantity} change={(value) => setQuantity(Math.max(1, value))} /><button className="button primary" disabled={!food.available || !ready} onClick={() => {
          const selection = { food: food._id, quantity, options }
          const current = lines.find((line) => lineKey(line) === lineKey(selection))
          if ((!current && lines.length >= 35) || (current && current.quantity + quantity > 20)) return dispatch(notify('Your cart has reached the limit for this selection.', 'error'))
          dispatch(actions.add(selection)); dispatch(notify(food.name + ' added to cart.'))
        }}>{food.available ? 'Add to cart · ' + money((food.price + extra) * quantity) : 'Sold out'}</button></div>
      </section>
    </div>
    <section className="home-section"><h2>Diner reviews</h2>{reviews.length ? <div className="reviews-grid">{reviews.map((review) => <article className="review-card" key={review._id}><span className="rating"><Star size={15} fill="currentColor" />{review.rating}</span><p>{review.comment}</p><div><strong>{review.user?.name}</strong><small>{date(review.createdAt)}</small></div></article>)}</div> : <p className="muted">Reviews will appear here after diners rate this dish.</p>}</section>
  </>
}
export function Offers() {
  const coupons = useResource('/catalog/offers')
  const deals = useResource('/catalog/foods?group=offers&limit=8')
  const dispatch = useDispatch()
  return <div className="wrap inside"><div className="page-title"><h1>Offers & savings</h1><p>Find current discounts and apply a coupon at checkout.</p></div>
    <Resource resource={coupons}>{(items) => items.length ? <div className="coupon-grid">{items.map((coupon) => <article className="coupon-card" key={coupon._id}><Tag size={24} /><h2>{coupon.kind === 'percent' ? coupon.value + '%' : money(coupon.value)} off</h2><p>Minimum food subtotal {money(coupon.minimum)}{coupon.cap ? ' · Save up to ' + money(coupon.cap) : ''}</p><button className="button outline" onClick={async () => {
      try { await navigator.clipboard.writeText(coupon.code); dispatch(notify('Copied ' + coupon.code + '.')) } catch { dispatch(notify('Use code ' + coupon.code + ' at checkout.')) }
    }}>Copy {coupon.code}</button></article>)}</div> : <p className="muted">No active coupons today.</p>}</Resource>
    <section className="home-section"><div className="section-head"><h2>Deals on dishes</h2><Link className="button outline" to="/menu?group=offers">View all deals</Link></div><Resource resource={deals}>{({ items }) => <div className="food-grid">{items.map((food) => <FoodCard food={food} key={food._id} />)}</div>}</Resource></section>
  </div>
}
