import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import { formatPriceFull, formatTimeAgo } from '../utils/format'
import { categoryIcons } from '../data/categories.jsx'
import HeartIcon from './icons/HeartIcon'
import MapPinIcon from './icons/MapPinIcon'
import PostIcon from './icons/PostIcon'
import DocumentIcon from './icons/DocumentIcon'
import VerifiedShieldIcon from './icons/VerifiedShieldIcon'
import SpeechBubbleIcon from './icons/SpeechBubbleIcon'
import GlobeIcon from './icons/GlobeIcon'

const SLOTS = [
  { cls: 'hcard-1', thumb: 'h1' },
  { cls: 'hcard-2', thumb: 'h2' },
  { cls: 'hcard-3', thumb: 'h3' },
  { cls: 'hcard-4', thumb: 'h4' },
]

// The hero shows the site's most valuable live ads: the highest-priced
// approved, unsold listings, those with a photo first. Sample cards are
// shown only if there are no live listings at all.
async function fetchTopListings() {
  const { data, error } = await supabase
    .from('listings')
    .select('*')
    .eq('moderation_status', 'approved')
    .not('price', 'is', null)
    .order('price', { ascending: false })
    .limit(30)
  if (error) return null
  const live = (data ?? []).filter(l => l.badge !== 'Sold' && l.price > 0)
  const withPhoto = live.filter(l => l.images?.length)
  const withoutPhoto = live.filter(l => !l.images?.length)
  return [...withPhoto, ...withoutPhoto].slice(0, 4)
}

// Revolve the cards round an ellipse: the card at the front is full size and
// on top, those behind are smaller, higher up and dimmer, so every card is
// partly visible and each comes to the front in turn. One lap takes
// LAP_MS; it pauses while the pointer is over the cards. With reduced
// motion the cards are placed round the ellipse and stay still.
const LAP_MS = 24000

function useOrbit(stackRef, cardRefs, count) {
  useEffect(() => {
    const stack = stackRef.current
    if (!stack || !count) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let angle = 0, last = performance.now(), paused = false, raf = 0

    function place() {
      const rx = stack.clientWidth * 0.38
      const ry = Math.min(120, stack.clientHeight * 0.22)
      for (let i = 0; i < count; i++) {
        const el = cardRefs.current[i]
        if (!el) continue
        const a = angle + (i * 2 * Math.PI) / count
        const depth = (Math.cos(a) + 1) / 2 // 1 = front, 0 = back
        const x = Math.sin(a) * rx
        const y = (depth - 0.5) * 2 * ry
        const s = 0.68 + 0.32 * depth
        el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(3)})`
        el.style.zIndex = String(Math.round(depth * 100))
        el.style.opacity = (0.6 + 0.4 * depth).toFixed(3)
      }
    }

    function tick(now) {
      if (!paused) angle -= ((now - last) / LAP_MS) * 2 * Math.PI
      last = now
      place()
      raf = requestAnimationFrame(tick)
    }

    const pause = () => { paused = true }
    const resume = () => { paused = false }
    stack.addEventListener('mouseenter', pause)
    stack.addEventListener('mouseleave', resume)
    if (still) place()
    else raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      stack.removeEventListener('mouseenter', pause)
      stack.removeEventListener('mouseleave', resume)
    }
  }, [stackRef, cardRefs, count])
}

const sampleCards = [
  {
    cls: 'hcard-1', thumb: 'h1', badge: 'Featured', badgeCls: 'badge-new',
    title: 'Maruti Swift VXi 2021', price: '₹4,25,000', meta: 'Mumbai · 45,000 km',
    Icon: categoryIcons.vehicles,
  },
  {
    cls: 'hcard-2', thumb: 'h2', badge: 'Hot', badgeCls: 'badge-hot',
    title: 'iPhone 14 Pro 256GB', price: '₹72,000', meta: 'Bangalore · Excellent',
    Icon: categoryIcons.mobiles,
  },
  {
    cls: 'hcard-3', thumb: 'h3', badge: null, badgeCls: null,
    title: 'Royal Enfield 350', price: '₹1,65,000', meta: 'Chennai · 28K km',
    Icon: categoryIcons.bikes,
  },
  {
    cls: 'hcard-4', thumb: 'h4', badge: null, badgeCls: null,
    title: 'MacBook Air M2', price: '₹82,000', meta: 'Delhi · 8 months old',
    Icon: categoryIcons.electronics,
  },
]

const trustBadges = [
  { text: 'Free to post', Icon: DocumentIcon },
  { text: 'Email verified', Icon: VerifiedShieldIcon },
  { text: 'Direct chat', Icon: SpeechBubbleIcon },
  { text: 'All India', Icon: GlobeIcon },
]

export default function Hero() {
  const { setPostOpen, setActiveListing, listingsKey } = useApp()
  // null = still loading; [] = none found (fall back to samples)
  const [top, setTop] = useState(null)
  const stackRef = useRef(null)
  const cardRefs = useRef([])

  useEffect(() => {
    let cancelled = false
    fetchTopListings().then(list => { if (!cancelled) setTop(list ?? []) })
    return () => { cancelled = true }
  }, [listingsKey])

  const cards = top === null
    ? []
    : top.length
      ? top.map((l, i) => ({
          ...SLOTS[i],
          listing: l,
          badge: l.badge || null, badgeCls: l.badge_class || 'badge-new',
          title: l.title,
          price: formatPriceFull(l.price),
          meta: [l.location, formatTimeAgo(l.created_at)].filter(Boolean).join(' · '),
          image: l.images?.[0] ?? null,
          Icon: categoryIcons[l.category] ?? categoryIcons.all,
        }))
      : sampleCards

  useOrbit(stackRef, cardRefs, cards.length)

  return (
    <section id="hero">
      <div className="hero-noise" />
      <div className="hero-ring" />
      <div className="hero-ring" />

      <div className="hero-inner container" style={{ maxWidth: 1200 }}>
        {/* Left */}
        <div className="hero-left">
          <div className="hero-eyebrow">India's Trusted Marketplace</div>

          <h1 className="hero-h">
            Buy &amp; Sell<br />
            <em>Anything</em><br />
            <span>Across India</span>
          </h1>

          <p className="hero-desc">
            From preloved smartphones to classic cars — discover listings across every city in India. Free to post, free to buy.
          </p>

          <div className="hero-actions">
            <button className="btn btn-dark btn-lg hero-cta" onClick={() => setPostOpen(true)}>
              <PostIcon size={16} />
              Post Free Ad
            </button>
            <a href="#listings" className="btn btn-ghost btn-lg hero-cta">Browse Listings</a>
          </div>

          <div className="hero-trust" style={{ gap: 16 }}>
            {trustBadges.map(({ Icon, text }) => (
              <div key={text} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 500, color: 'var(--grape)' }}>
                <span style={{ display: 'flex', alignItems: 'center', color: 'var(--grape)' }}><Icon size={14} /></span> {text}
              </div>
            ))}
          </div>
        </div>

        {/* Right — floating cards */}
        <div className="hero-right">
          <div className="hero-card-stack" ref={stackRef}>
            {cards.map((card, i) => (
              <div
                key={card.listing?.id ?? card.cls}
                ref={el => { cardRefs.current[i] = el }}
                className="hcard hcard-orbit"
                onClick={card.listing ? () => setActiveListing(card.listing) : undefined}
                style={card.listing ? { cursor: 'pointer' } : undefined}
              >
                <div className={`hcard-thumb ${card.thumb}`}>
                  {card.image
                    ? <img src={card.image} alt={card.title} decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <card.Icon size={38} style={{ opacity: 0.55 }} />}
                  {card.badge && (
                    <div className={`hcard-badge ${card.badgeCls}`} style={{ zIndex: 2 }}>{card.badge}</div>
                  )}
                  <div className="hcard-save" style={{ zIndex: 2 }}><HeartIcon size={14} /></div>
                </div>
                <div className="hcard-body">
                  <div className="hcard-title">{card.title}</div>
                  <div className="hcard-price">{card.price}</div>
                  <div className="hcard-meta">
                    <MapPinIcon size={10} /> {card.meta}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
