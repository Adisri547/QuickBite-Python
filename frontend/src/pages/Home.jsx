import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Clock3, Flame, Quote, Search, ShieldCheck, Star, Tag, Utensils } from 'lucide-react'
import { motion } from 'framer-motion'
import { FoodCard, CategoryCard, RestaurantCard } from '../components/Food'
import { Resource } from '../components/ui'
import { useResource } from '../hooks/useResource'

const headline = (title, sub, to, label) => <div className="section-head home-heading"><div><h2>{title}</h2><p>{sub}</p></div>{to && <Link className="button outline" to={to}>{label}</Link>}</div>
const featured = {
  trending: ['classic-margherita', 'double-smash-burger', 'hyderabadi-chicken-biryani', 'street-style-hakka-noodles'],
  recommended: ['avocado-harvest-bowl', 'chicken-shawarma-roll', 'warm-fudge-brownie', 'mint-lime-cooler'],
}
export default function Home() {
  const [search, setSearch] = useState('')
  const navigate = useNavigate()
  const categories = useResource('/catalog/categories')
  const restaurants = useResource('/catalog/restaurants')
  const trending = useResource('/catalog/foods?group=featured&limit=40')
  const best = useResource('/catalog/foods?group=bestseller&limit=4')
  const reviews = useResource('/catalog/reviews')
  const chosen = (data, list) => list.map((slug) => data.items.find((food) => food.slug === slug)).filter(Boolean)
  return <div className="wrap home">
    <section className="hero">
      <div className="hero-picture"><img src="/food/hero.jpg" alt="Pepperoni pizza fresh from the oven" fetchPriority="high" /></div>
      <motion.div className="hero-content" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        <span className="hero-kicker"><Flame size={15} fill="currentColor" /> THE GOOD FOOD CLUB</span>
        <h1>Good food.<br /><em>Great mood.</em></h1>
        <p>From street-side favourites to weekend comfort food, discover the best bites around Bengaluru.</p>
        <form className="hero-search" onSubmit={(event) => { event.preventDefault(); navigate('/menu' + (search.trim() ? '?q=' + encodeURIComponent(search.trim()) : '')) }}>
          <Search aria-hidden="true" size={21} /><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search for dishes or restaurants" placeholder="Try “biryani” or “pizza”" /><button className="button primary">Find food</button>
        </form>
      </motion.div>
      <Link className="hero-sticker" to="/offers"><Tag size={19} /><strong>20% OFF</strong><span>Use QUICK20</span></Link>
    </section>
    <div className="home-benefits"><span><Clock3 size={19} /> Real-time order updates</span><span><Utensils size={19} /> 8 neighbourhood kitchens</span><span><ShieldCheck size={19} /> Cash on Delivery available</span></div>
    <section className="home-section">
      {headline('What are you craving?', 'Find your favourite flavours.', '/menu', 'Browse menu')}
      <Resource resource={categories}>{(items) => <div className="categories">{items.map((category) => <CategoryCard category={category} key={category._id} />)}</div>}</Resource>
    </section>
    <section className="home-section">
      {headline('Trending dishes', 'The dishes we’re reaching for right now.', '/menu?group=featured', 'See all dishes')}
      <Resource resource={trending}>{(data) => <div className="food-grid">{chosen(data, featured.trending).map((food) => <FoodCard food={food} key={food._id} />)}</div>}</Resource>
    </section>
    <section className="offer-band">
      <div><span><Tag size={15} /> QUICKBITE OFFERS</span><h2>Take 20% off your next bite.</h2><p>Use QUICK20 on food orders of ₹299 or more. Save up to ₹100.</p><Link className="button" to="/offers">See offers</Link></div><img src="/food/cheeseburger.jpg" alt="" loading="lazy" />
    </section>
    <section className="home-section">
      {headline('Popular restaurants', 'Meet the kitchens behind your favourites.', '/restaurants', 'All restaurants')}
      <Resource resource={restaurants}>{(items) => <div className="restaurant-grid">{items.slice(0, 4).map((restaurant) => <RestaurantCard restaurant={restaurant} key={restaurant._id} />)}</div>}</Resource>
    </section>
    <section className="home-section">
      {headline('Bestsellers', 'Tried, loved, and ordered again.', '/menu?group=bestseller', 'See bestsellers')}
      <Resource resource={best}>{(data) => <div className="food-grid">{data.items.map((food) => <FoodCard food={food} key={food._id} />)}</div>}</Resource>
    </section>
    <section className="home-section">
      {headline('A little something different', 'Browse our recommendations.', '/menu', 'Explore menu')}
      <Resource resource={trending}>{(data) => <div className="food-grid">{chosen(data, featured.recommended).map((food) => <FoodCard food={food} key={food._id} />)}</div>}</Resource>
    </section>
    <section className="home-section">
      {headline('Straight from the table', 'What QuickBite diners are saying.')}
      <Resource resource={reviews}>{(items) => <div className="reviews-grid">{items.slice(0, 3).map((review) => <article className="review-card" key={review._id}><Quote size={24} /><p>{review.comment}</p><div><strong>{review.user?.name}</strong><span className="rating"><Star size={14} fill="currentColor" />{review.rating}</span></div></article>)}</div>}</Resource>
    </section>
  </div>
}
