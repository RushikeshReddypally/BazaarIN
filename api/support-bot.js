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
// Returns: { reply: string, buttons: [...], listings: [...], provider }
//
// AI provider, picked by which key is set:
//   ANTHROPIC_API_KEY  Claude Haiku 5.5 (preferred; paid per message)
//   GEMINI_API_KEY     Google Gemini free tier, used until a Claude key is
//                      added. Google may use free-tier chats to improve its
//                      products, so the chat asks users not to share
//                      personal details. Optional GEMINI_MODEL overrides the model.
// Also needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for listing search.
//
// Open to guests, since people need help before they sign in. History,
// message length and replies are capped, with a per-IP limit.

import Anthropic from '@anthropic-ai/sdk'
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { CONTENT } from '../src/data/contentPages.js'

const CLAUDE_MODEL = 'claude-haiku-5-5'
// Free-tier Gemini models. "minimal" thinking keeps Flash-Lite quick; the
// backup (used when the main one is overloaded) takes "low".
const GEMINI_MODEL = { id: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', thinking: 'MINIMAL' }
const GEMINI_BACKUP = { id: 'gemini-3.6-flash', thinking: 'LOW' }
const MAX_TURNS = 12          // messages of history sent to the model
const MAX_CHARS = 800         // per message
const MAX_TOOL_ROUNDS = 4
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
// visitor from hammering the bot; the provider's limits are the hard cap.
const hits = new Map()
function rateLimited(ip) {
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter(t => now - t < RATE_WINDOW)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return recent.length > RATE_LIMIT
}

function provider() {
  if (process.env.ANTHROPIC_API_KEY) return 'claude'
  if (process.env.GEMINI_API_KEY) return 'gemini'
  return null
}

let anthropic, supabase
function db() {
  supabase ??= createClient(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    { auth: { persistSession: false } },
  )
  return supabase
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
- Whenever your answer mentions a screen or page (Post Ad, My Ads, Messages, Profile, Sign in, Safety Tips, Report a Problem and so on), also call show_buttons in the same turn so the user can open it in one tap. Do this for almost every how-to and safety answer. Offer at most 3 buttons, and do not mention the buttons in your text.
- When someone wants to find or buy something, call search_listings and mention what you found in a sentence; the listings appear as cards under your reply. If nothing matches, say so and suggest widening the search or browsing the category.
- You cannot see anyone's account, messages, ads or payments, and you cannot change anything. For account-specific problems, open the right screen or point to support.
- Safety comes first. If someone describes advance payment requests, OTP or bank detail requests, shipping before payment, or other red flags, warn them clearly and show the Safety Tips or Report a Problem page.
- Stay on BazaarTrade topics. Politely decline unrelated requests.
- If someone shares personal details here (phone number, Aadhaar, OTP, bank or card numbers, passwords), ask them not to share these in this chat.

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

// ── Tools, shared by both providers ─────────────────────────────────────────
// Each tool: a zod input schema and a run(input, out) that returns text for
// the model and records cards/buttons in `out` for the page.

const TOOLS = {
  search_listings: {
    description: 'Search live BazaarTrade listings that are still for sale. Returns up to 6 newest matches.',
    schema: z.object({
      query: z.string().optional().describe('Words to match in the title or description, e.g. "iphone 13"'),
      category: z.enum(CATEGORY_IDS).optional(),
      city: z.string().optional().describe('City name, e.g. "Hyderabad"'),
      min_price: z.number().int().optional().describe('INR'),
      max_price: z.number().int().optional().describe('INR'),
    }),
    async run({ query, category, city, min_price, max_price }, out) {
      let q = db().from('listings')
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
        out.listings.set(l.id, {
          id: l.id, title: l.title, price: l.price, location: l.location, category: l.category,
          image: Array.isArray(l.images) ? l.images[0] || null : null,
        })
      }
      if (!found.length) return 'No matching listings.'
      return found.map(l => `- ${l.title} | ₹${Number(l.price).toLocaleString('en-IN')} | ${l.location || 'location not given'} | ${CATEGORIES[l.category] || l.category}`).join('\n')
    },
  },
  show_buttons: {
    description: 'Show buttons under your reply that open a screen on the site. Call at most once per reply.',
    schema: z.object({
      buttons: z.array(z.object({
        action: z.enum(ACTIONS),
        label: z.string().describe('Short button text, 1 to 4 words'),
        page: z.enum(PAGES).optional().describe('Only for open_page'),
        category: z.enum(CATEGORY_IDS).optional().describe('Only for browse'),
        city: z.string().optional().describe('Only for browse'),
      })).max(3),
    }),
    async run({ buttons }, out) {
      for (const b of buttons) {
        if (out.buttons.length >= 3) break
        if (b.action === 'open_page' && !b.page) continue
        out.buttons.push({
          action: b.action, label: b.label.slice(0, 30),
          ...(b.page && { page: b.page }), ...(b.category && { category: b.category }),
          ...(b.city && { city: b.city.slice(0, 40) }),
        })
      }
      return 'Buttons shown.'
    },
  },
}

// ── Claude ──────────────────────────────────────────────────────────────────

async function askClaude(messages, out) {
  anthropic ??= new Anthropic() // reads ANTHROPIC_API_KEY
  const tools = Object.entries(TOOLS).map(([name, t]) => betaZodTool({
    name, description: t.description, inputSchema: t.schema, run: input => t.run(input, out),
  }))
  let final
  try {
    final = await anthropic.beta.messages.toolRunner({
      model: CLAUDE_MODEL,
      max_tokens: 2048,
      max_iterations: MAX_TOOL_ROUNDS,
      output_config: { effort: 'low' }, // quick replies for a help chat
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools,
      messages,
    })
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { status: 429, error: 'The assistant is busy. Try again in a minute.' }
    if (err instanceof Anthropic.AuthenticationError) console.error('support-bot: bad ANTHROPIC_API_KEY')
    else if (err instanceof Anthropic.APIError) console.error('support-bot claude', err.status, err.message)
    else console.error('support-bot claude', err)
    return { status: 502, error: 'The assistant is not available right now.' }
  }
  if (final.stop_reason === 'refusal') return { refused: true }
  return { text: final.content.filter(b => b.type === 'text').map(b => b.text).join('\n') }
}

// ── Gemini (free tier) ──────────────────────────────────────────────────────
// Plain REST generateContent with function calling. The model's turns are
// sent back unchanged so any thoughtSignature stays inside its original part.

const GEMINI_DECLARATIONS = Object.entries(TOOLS).map(([name, t]) => {
  const { $schema, ...schema } = z.toJSONSchema(t.schema)
  return { name, description: t.description, parametersJsonSchema: schema }
})

async function askGemini(messages, out) {
  const deadline = Date.now() + 25_000
  const contents = messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }))
  let model = GEMINI_MODEL
  let textOnly = false
  const said = []
  const send = (m, lastRound) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m.id)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents,
      tools: [{ functionDeclarations: GEMINI_DECLARATIONS }],
      // On the last round, ask for a plain answer so the loop always ends.
      toolConfig: { functionCallingConfig: { mode: lastRound ? 'NONE' : 'AUTO' } },
      generationConfig: { maxOutputTokens: 1024, thinkingConfig: { thinkingLevel: m.thinking } },
    }),
    // Each call gets what is left of a 25 s budget (Vercel allows 30 s), at most 12 s.
    signal: AbortSignal.timeout(Math.max(1000, Math.min(12_000, deadline - Date.now()))),
  })
  for (let round = 1; round <= MAX_TOOL_ROUNDS; round++) {
    // Tools are turned off on the last round, or after a turn that came back empty.
    const lastRound = round === MAX_TOOL_ROUNDS || textOnly
    let res
    try {
      res = await send(model, lastRound)
      // The free tier is sometimes overloaded (503). Retry once; on the first
      // round, when no model turn is in the history yet, switch to the backup model.
      if (res.status === 503 || res.status === 500) {
        console.error('support-bot gemini', res.status, model.id, 'retrying')
        await new Promise(r => setTimeout(r, 700))
        if (round === 1 && GEMINI_BACKUP.id !== model.id) model = GEMINI_BACKUP
        res = await send(model, lastRound)
      }
    } catch (err) {
      console.error('support-bot gemini network', err.message)
      if (said.length) return { text: said.join('\n\n') } // keep an answer already written
      return { status: 503, error: 'The free AI assistant is busy right now. Please try again in a minute.' }
    }
    const body = await res.json().catch(() => ({}))
    if (!res.ok && said.length) { // a later round failed; the answer is already written
      console.error('support-bot gemini', res.status, body.error?.message)
      return { text: said.join('\n\n') }
    }
    if (res.status === 503) {
      console.error('support-bot gemini 503', body.error?.message)
      return { status: 503, error: 'The free AI assistant is busy right now. Please try again in a minute.' }
    }
    if (res.status === 429) {
      console.error('support-bot gemini 429', body.error?.message)
      return { status: 429, error: 'The free AI assistant has reached its limit for now. Please try again later, or email support.bazaartrade@gmail.com.' }
    }
    if (!res.ok) {
      console.error('support-bot gemini', res.status, body.error?.message)
      return { status: 502, error: 'The assistant is not available right now.' }
    }
    if (body.promptFeedback?.blockReason) return { refused: true }
    const cand = body.candidates?.[0]
    const parts = cand?.content?.parts || []
    const calls = parts.filter(p => p.functionCall)
    // Gemini often writes its answer in the same turn as a tool call and then
    // sends an empty turn, so keep the text from every turn.
    const text = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim()
    if (text) said.push(text)
    if (!calls.length) {
      if (!said.length && ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(cand?.finishReason)) return { refused: true }
      // Nothing written at all yet: ask once more, for words only.
      if (!said.length && !lastRound) { textOnly = true; continue }
      return { text: said.join('\n\n') }
    }
    contents.push(cand.content) // unchanged, keeps thought signatures in place
    const results = []
    for (const p of calls) {
      const { name, args, id } = p.functionCall
      const tool = TOOLS[name]
      const parsed = tool?.schema.safeParse(args ?? {})
      const result = !tool ? `Unknown tool ${name}.`
        : !parsed.success ? `Invalid input: ${parsed.error.issues.map(i => i.message).join('; ')}`
        : await tool.run(parsed.data, out)
      results.push({ functionResponse: { name, ...(id && { id }), response: { result } } })
    }
    contents.push({ role: 'user', parts: results })
  }
  return { text: said.join('\n\n') }
}

// When the model offers no buttons itself (smaller models often skip the
// tool), add them from the screens the answer mentions.
const BUTTON_HINTS = [
  [/post (an |your |a free )?ad|post ad/i, { action: 'post_ad', label: 'Post an ad' }],
  [/my ads/i, { action: 'my_ads', label: 'Open My Ads' }],
  [/verified|verification|aadhaar/i, { action: 'profile', label: 'Get verified' }],
  [/messages|chat with (the )?seller/i, { action: 'messages', label: 'Open Messages' }],
  [/favourite|wishlist/i, { action: 'favourites', label: 'My Favourites' }],
  [/address/i, { action: 'profile_addresses', label: 'My Addresses' }],
  [/sign out|delete (your |my )?account/i, { action: 'profile_security', label: 'Account security' }],
  [/profile/i, { action: 'profile', label: 'Open Profile' }],
  [/advance|scam|fraud|never pay|public place|safety|otp/i, { action: 'open_page', label: 'Safety tips', page: 'Safety Tips' }],
  [/report/i, { action: 'open_page', label: 'Report a problem', page: 'Report a Problem' }],
  [/sign in|log in|login/i, { action: 'sign_in', label: 'Sign in' }],
]
function inferButtons(text, signedIn) {
  const picked = []
  for (const [re, b] of BUTTON_HINTS) {
    if (picked.length >= 3) break
    if (b.action === 'sign_in' && signedIn) continue
    if (picked.some(p => p.action === b.action && p.page === b.page)) continue
    if (b.action === 'profile' && picked.some(p => p.action === 'profile')) continue
    if (re.test(text)) picked.push(b)
  }
  return picked
}

// ── Handler ─────────────────────────────────────────────────────────────────

export async function POST(request) {
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local'
  if (rateLimited(ip)) return json(429, { error: "You're sending messages quickly. Please wait a few minutes." })

  const which = provider()
  if (!which) { console.error('support-bot: no ANTHROPIC_API_KEY or GEMINI_API_KEY set'); return json(503, { error: 'The assistant is not available right now.' }) }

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

  const out = { buttons: [], listings: new Map() }
  const result = which === 'claude' ? await askClaude(messages, out) : await askGemini(messages, out)
  if (result.error) return json(result.status, { error: result.error })
  if (result.refused) {
    return json(200, { reply: "Sorry, I can't help with that. For anything about buying or selling on BazaarTrade, just ask.", buttons: [], listings: [], provider: which })
  }
  const reply = result.text.trim() || (out.listings.size ? 'Here is what I found.' : 'Sorry, I could not answer that. Try asking another way, or email support.bazaartrade@gmail.com.')
  return json(200, {
    reply,
    buttons: out.buttons.length || out.listings.size ? out.buttons : inferButtons(reply, !!ctx.signedIn),
    listings: [...out.listings.values()].slice(0, 6),
    provider: which,
  })
}

// GET /api/support-bot — lets the page hide the Help button until a key is set.
export async function GET() {
  return new Response(JSON.stringify({ available: !!provider() }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60' },
  })
}
