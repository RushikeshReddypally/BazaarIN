// POST /api/support-bot — the BazaarTrade help assistant.
//
// Answers questions across the whole journey (signing in, finding items,
// contacting sellers, posting and managing ads, profile, verification,
// safety, reporting) and can:
//   - search live listings            (tool: search_listings)
//   - offer buttons that open screens (tool: show_buttons)
//
// Body: { messages: [{ role: 'user'|'assistant', content: string }],
//         context?: { signedIn?: boolean, city?: string, category?: string } }
// Returns: { reply: string, buttons: [...], listings: [...] }
//
// Open to guests too, since people need help before they sign in. Costs are
// kept small: Claude Haiku 5.5, short history, short replies, and a per-IP
// limit. Server env: ANTHROPIC_API_KEY, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY.

import Anthropic from '@anthropic-ai/sdk'
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { CONTENT } from '../src/data/contentPages.js'

const MODEL = 'claude-haiku-5-5'
const MAX_TURNS = 12          // messages of history sent to the model
const MAX_CHARS = 800         // per message
const RATE_LIMIT = 30         // messages per IP per window
const RATE_WINDOW = 10 * 60 * 1000

const CATEGORIES = {
  vehicles: 'Cars', bikes: 'Bikes', mobiles: 'Mobiles', electronics: 'Electronics',
  property: 'Property', furniture: 'Furniture', fashion: 'Fashion', books: 'Books',
  sports: 'Sports', pets: 'Pets', gaming: 'Gaming', services: 'Services', kids: 'Kids',
}
const CATEGORY_IDS = Object.keys(CATEGORIES)
const PAGES = ['Help Center', 'Safety Tips', 'Community Guidelines', 'Report a Problem', 'About Us',
  'Terms of Service', 'Privacy Policy', 'Grievance Redressal']
const ACTIONS = ['sign_in', 'post_ad', 'my_ads', 'messages', 'favourites', 'cart', 'notifications',
  'profile', 'profile_addresses', 'profile_security', 'browse', 'open_page']

// Best effort: each warm server instance keeps its own count. It stops one
// visitor from hammering the bot; the Console spend limit is the hard cap.
const hits = new Map()
function rateLimited(ip) {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return recent.length > RATE_LIMIT
}

let anthropic, supabase
function clients() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set")
  anthropic ??= new Anthropic() // reads ANTHROPIC_API_KEY
  supabase ??= createClient(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    { auth: { persistSession: false } },
  )
  return { anthropic, supabase }
}

const KNOWLEDGE = ['Help Center', 'Safety Tips', 'Community Guidelines', 'Report a Problem', 'About Us', 'Grievance Redressal']
  .filter(p => CONTENT[p])
  .map(p => `=== ${p} ===\n${CONTENT[p].body}`)
  .join('\n\n')

const SYSTEM = `You are the BazaarTrade Assistant, the help chat on BazaarTrade.in, a free classifieds marketplace in India where people buy and sell used and new items locally. You help buyers and sellers with every step of using the site.

How to answer:
- Be short and friendly: 1 to 4 sentences, or a few numbered steps for how-to questions. Plain text, no markdown headings, no emoji.
- Reply in the language the user writes in (English, Hindi, Telugu, Hinglish and so on).
- Only describe features listed below. If you do not know, say so and point to support.bazaartrade@gmail.com. Never invent features, prices, policies or timelines.
- When a screen would help, call show_buttons so the user can open it in one tap. Offer at most 3 buttons.
- When someone wants to find or buy something, call search_listings and mention what you found in a sentence; the listings appear as cards under your reply. If nothing matches, say so and suggest widening the search or browsing the category.
- You cannot see anyone's account, messages, ads or payments, and you cannot change anything. For account-specific problems, open the right screen or point to support.
- Safety comes first. If someone describes advance payment requests, OTP or bank detail requests, shipping before payment, or other red flags, warn them clearly and show the Safety Tips or Report a Problem page.
- Stay on BazaarTrade topics. Politely decline unrelated requests.

How the site works:
Signing in: the "Sign in" button at the top. Continue with Google, or with email (a magic link arrives by email, no password). Signing in is needed to post ads, chat with sellers and see messages. Browsing is open to everyone.
Finding items: pick a category from the strip under the banner (Cars, Bikes, Mobiles, Electronics, Property, Furniture, Fashion, Books, Sports, Pets, Gaming, Services, Kids), choose a city with the location picker at the top, then use the "Search listings…" box, filters and sort in the listings section.
A listing page shows photos, Item Overview, Description and the seller. Buttons: "Chat with Seller" (needs sign-in), the heart to save it to Favourites, and Add to cart. The cart is a shortlist kept on this device; there is no online payment or checkout on BazaarTrade, buyers and sellers pay each other directly when they meet.
Messages: the Messages icon at the top lists all chats. The bell shows notifications, such as new messages about your ads.
Posting an ad: the "Post Ad" button. Sign in, choose a category, fill in the category details, title, description, price (and original price if you like), location, and add up to 10 photos. Posting is free with no commission. The ad goes live right away.
My Ads: the "My Ads" screen lists your ads, where you can edit, delete or mark an ad as sold. Sold ads show a Sold badge for about 2 days and then drop out of the listings.
Profile: Basic Info (name, city, contact number), My Addresses (saved pickup or meetup spots used when chatting), Security (sign out other devices; delete your account in the Danger Zone).
Verified seller badge: Profile, Basic Info, Get Started under "Got a verified badge yet?". You take a photo of your Aadhaar card and a selfie; the team reviews it and the status shows "Pending review" until approved.
Support: email support.bazaartrade@gmail.com, replies within 24 hours. Report fraud or bad listings through the Report a Problem page.

Button actions for show_buttons:
sign_in, post_ad, my_ads, messages, favourites, cart, notifications, profile, profile_addresses, profile_security, browse (set category and/or city), open_page (set page to one of: ${PAGES.join(', ')}).

Site pages for reference:

${KNOWLEDGE}`

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

// Characters that would change the meaning of a PostgREST filter.
const safeTerm = s => s.replace(/[%,()*:."'\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)

export async function POST(request) {
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local'
  if (rateLimited(ip)) return json(429, { error: "You're sending messages quickly. Please wait a few minutes." })

  let anthropic, supabase
  try { ({ anthropic, supabase } = clients()) }
  catch (err) { console.error('support-bot config:', err.message); return json(503, { error: 'The assistant is not available right now.' }) }

  let body
  try { body = await request.json() } catch { return json(400, { error: 'Invalid request.' }) }

  // Keep the recent, well-formed part of the chat, starting on a user turn.
  let messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: m.role, content: m.content.trim().slice(0, MAX_CHARS) }))
    .slice(-MAX_TURNS)
  while (messages.length && messages[0].role !== 'user') messages.shift()
  messages = messages.filter((m, i) => i === 0 || m.role !== messages[i - 1].role)
  if (!messages.length || messages.at(-1).role !== 'user') return json(400, { error: 'Type a question first.' })

  const ctx = body.context || {}
  const contextNote = [
    `The user is ${ctx.signedIn ? 'signed in' : 'not signed in'}.`,
    typeof ctx.city === 'string' && ctx.city && ctx.city !== 'all' ? `Their selected city is ${ctx.city.slice(0, 40)}.` : '',
    CATEGORIES[ctx.category] ? `They are browsing ${CATEGORIES[ctx.category]}.` : '',
  ].filter(Boolean).join(' ')
  messages[messages.length - 1] = {
    role: 'user',
    content: `${messages.at(-1).content}\n\n<page_context>${contextNote}</page_context>`,
  }

  const buttons = []
  const listings = new Map()

  const searchListings = betaZodTool({
    name: 'search_listings',
    description: 'Search live BazaarTrade listings that are still for sale. Returns up to 6 newest matches.',
    inputSchema: z.object({
      query: z.string().optional().describe('Words to match in the title or description, e.g. "iphone 13"'),
      category: z.enum(CATEGORY_IDS).optional(),
      city: z.string().optional().describe('City name, e.g. "Hyderabad"'),
      min_price: z.number().int().optional().describe('INR'),
      max_price: z.number().int().optional().describe('INR'),
    }),
    run: async ({ query, category, city, min_price, max_price }) => {
      let q = supabase.from('listings')
        .select('id, title, description, price, location, category, images, badge')
        .order('created_at', { ascending: false })
        .limit(40)
      if (category) q = q.eq('category', category)
      const cityTerm = city && safeTerm(city)
      if (cityTerm) q = q.ilike('location', `%${cityTerm}%`)
      if (Number.isFinite(min_price)) q = q.gte('price', min_price)
      if (Number.isFinite(max_price)) q = q.lte('price', max_price)
      // The first word narrows the query in the database; the rest are checked here.
      const words = query ? safeTerm(query).toLowerCase().split(' ').filter(w => w.length > 1).slice(0, 4) : []
      if (words[0]) q = q.or(`title.ilike.%${words[0]}%,description.ilike.%${words[0]}%`)
      const { data, error } = await q
      if (error) { console.error('support-bot search', error.message); return 'Search is not available right now.' }
      const found = (data || [])
        .filter(l => l.badge !== 'Sold')
        .filter(l => { const text = `${l.title} ${l.description || ''}`.toLowerCase(); return words.every(w => text.includes(w)) })
        .slice(0, 6)
      for (const l of found) {
        listings.set(l.id, {
          id: l.id, title: l.title, price: l.price, location: l.location, category: l.category,
          image: Array.isArray(l.images) ? l.images[0] || null : null,
        })
      }
      if (!found.length) return 'No matching listings.'
      return found.map(l => `- ${l.title} | ₹${Number(l.price).toLocaleString('en-IN')} | ${l.location || 'location not given'} | ${CATEGORIES[l.category] || l.category}`).join('\n')
    },
  })

  const showButtons = betaZodTool({
    name: 'show_buttons',
    description: 'Show buttons under your reply that open a screen on the site. Call at most once per reply.',
    inputSchema: z.object({
      buttons: z.array(z.object({
        action: z.enum(ACTIONS),
        label: z.string().describe('Short button text, 1 to 4 words'),
        page: z.enum(PAGES).optional().describe('Only for open_page'),
        category: z.enum(CATEGORY_IDS).optional().describe('Only for browse'),
        city: z.string().optional().describe('Only for browse'),
      })).max(3),
    }),
    run: async ({ buttons: list }) => {
      for (const b of list) {
        if (buttons.length >= 3) break
        if (b.action === 'open_page' && !b.page) continue
        buttons.push({
          action: b.action, label: b.label.slice(0, 30),
          ...(b.page && { page: b.page }), ...(b.category && { category: b.category }),
          ...(b.city && { city: b.city.slice(0, 40) }),
        })
      }
      return 'Buttons shown.'
    },
  })

  let final
  try {
    final = await anthropic.beta.messages.toolRunner({
      model: MODEL,
      max_tokens: 2048,
      max_iterations: 4,
      output_config: { effort: 'low' }, // quick replies for a help chat
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools: [searchListings, showButtons],
      messages,
    })
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json(429, { error: 'The assistant is busy. Try again in a minute.' })
    if (err instanceof Anthropic.AuthenticationError) { console.error('support-bot: bad ANTHROPIC_API_KEY'); return json(503, { error: 'The assistant is not available right now.' }) }
    if (err instanceof Anthropic.APIError) { console.error('support-bot', err.status, err.message); return json(502, { error: 'The assistant is not available right now.' }) }
    console.error('support-bot', err)
    return json(502, { error: 'The assistant is not available right now.' })
  }

  if (final.stop_reason === 'refusal') {
    return json(200, { reply: "Sorry, I can't help with that. For anything about buying or selling on BazaarTrade, just ask.", buttons: [], listings: [] })
  }
  const reply = final.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim()
  return json(200, {
    reply: reply || 'Here is what I found.',
    buttons,
    listings: [...listings.values()].slice(0, 6),
  })
}
