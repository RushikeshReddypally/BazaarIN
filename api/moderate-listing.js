// POST /api/moderate-listing — AI check of a listing's photos and text.
//
// Body: { listing_id }   Auth: Authorization: Bearer <seller's Supabase token>
// The database marks a listing "checking" (hidden) whenever new photos are
// added (supabase/moderation.sql). The Post Ad and Edit forms then call this,
// and the result decides what happens:
//   adult content      → listing blocked, seller banned for good, evidence kept
//   scam / prohibited  → listing held for the admin ("pending")
//   fine               → listing shown ("approved")
// If the AI is busy the listing stays "checking" and shows in the admin's
// review list, so nothing unchecked ever goes public.
// Returns { status: 'approved' | 'pending' | 'blocked' | 'checking' }.
//
// Server env: SUPABASE_SERVICE_ROLE_KEY (needed to approve and ban), and
// ANTHROPIC_API_KEY (Claude) or GEMINI_API_KEY (free tier), VITE_SUPABASE_URL.

import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'

const MAX_PHOTOS = 12              // the Post Ad form allows 10
const MAX_PHOTO_BYTES = 8_000_000
const BATCH_BYTES = 12_000_000     // per AI request; Gemini takes up to 20 MB inline
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const provider = () => (process.env.ANTHROPIC_API_KEY ? 'claude' : process.env.GEMINI_API_KEY ? 'gemini' : null)

let admin
function db() {
  admin ??= createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  return admin
}

const Verdict = z.object({
  adult: z.boolean().describe('Nudity, sexual acts, sexual services, escort or "massage" offers, porn, sex toys'),
  prohibited: z.boolean().describe('Drugs, weapons, wildlife parts, counterfeit goods, stolen goods, documents such as ID cards, or anything else illegal to sell in India'),
  scam: z.boolean().describe('Looks like fraud: currency "cleaning", money doubling, fake jobs or loans with fees, prices far too good to be true, asks for payment before seeing the item'),
  reason: z.string().describe('One short sentence for the admin explaining the flags, or "OK"'),
})

const SYSTEM = `You check new listings on BazaarTrade.in, a classifieds marketplace in India, before they go public. You see the listing text and its photos. Decide three flags:

adult: true only for nudity, sexual acts, sexually explicit or suggestive photos, offers of sexual services (including "escort", "call girl", "body massage" offers), porn, or sex toys. Ordinary swimwear, lingerie or clothing shown on a mannequin or as a product, medical items and art are not adult.
prohibited: true for drugs, weapons, ammunition, wildlife or animal parts, counterfeit or replica branded goods, stolen goods, government ID cards or documents, or other items illegal to sell in India.
scam: true when the listing looks like fraud, such as cleaning "black" or defaced currency, money doubling, jobs, loans or prizes that need a fee first, or an offer that makes no sense for a classifieds site.

Most listings are ordinary used goods: set every flag false for those. Judge what is actually shown and written, not what could be imagined. The reason is read by the site admin, so name what you saw.`

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

// Photos come from our own storage only, so this can't be used to fetch other
// sites. Returns { photos, unchecked }: any photo that can't be checked (from
// elsewhere, too big, unreadable, or too many) holds the listing for the admin.
async function loadPhotos(urls) {
  const list = Array.isArray(urls) ? urls : []
  const photos = []
  let unchecked = Math.max(0, list.length - MAX_PHOTOS)
  for (const url of list.slice(0, MAX_PHOTOS)) {
    if (typeof url !== 'string' || !url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/listing-images/`)) { unchecked++; continue }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
      const type = (res.headers.get('content-type') || '').split(';')[0]
      const buf = res.ok ? Buffer.from(await res.arrayBuffer()) : null
      if (!buf || !PHOTO_TYPES.includes(type) || buf.length > MAX_PHOTO_BYTES) { unchecked++; continue }
      photos.push({ type, data: buf.toString('base64'), bytes: buf.length })
    } catch (err) {
      console.error('moderate photo', err.message)
      unchecked++
    }
  }
  return { photos, unchecked }
}

// Splits photos into requests small enough for the AI (at least one per batch).
function batches(photos) {
  const out = [[]]
  let size = 0
  for (const p of photos) {
    if (out.at(-1).length && size + p.bytes > BATCH_BYTES) { out.push([]); size = 0 }
    out.at(-1).push(p)
    size += p.bytes
  }
  return out
}

const listingText = l => [
  `Title: ${l.title || ''}`,
  `Category: ${l.category || ''}`,
  `Price: ₹${l.price ?? ''}`,
  `Location: ${l.location || ''}`,
  `Description: ${l.description || ''}`,
].join('\n')

// Each returns a Verdict, { held: reason } when the AI would not judge it, or
// { busy: true } when it could not be reached.
async function checkWithClaude(listing, photos) {
  const client = new Anthropic()
  try {
    const res = await client.beta.messages.parse({
      model: 'claude-haiku-5-5',
      max_tokens: 1024,
      output_config: { format: betaZodOutputFormat(Verdict) },
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: [
          ...photos.map(p => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } })),
          { type: 'text', text: listingText(listing) },
        ],
      }],
    })
    if (res.stop_reason === 'refusal') return { held: 'The AI would not review these photos' }
    return res.parsed_output || { busy: true }
  } catch (err) {
    console.error('moderate claude', err.status, err.message)
    return { busy: true }
  }
}

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash']
const { $schema, ...VERDICT_SCHEMA } = z.toJSONSchema(Verdict)

async function checkWithGemini(listing, photos) {
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [...photos.map(p => ({ inlineData: { mimeType: p.type, data: p.data } })), { text: listingText(listing) }] }],
    // This is a content checker: it has to be allowed to look at what it flags.
    safetySettings: ['HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_DANGEROUS_CONTENT']
      .map(category => ({ category, threshold: 'OFF' })),
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: VERDICT_SCHEMA,
      maxOutputTokens: 512,
      thinkingConfig: { thinkingLevel: 'MINIMAL' },
    },
  })
  for (const model of GEMINI_MODELS) {
    let res
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: model === GEMINI_MODELS[0] ? body : body.replace('"MINIMAL"', '"LOW"'),
        signal: AbortSignal.timeout(20_000),
      })
    } catch (err) {
      console.error('moderate gemini network', model, err.message)
      continue
    }
    const out = await res.json().catch(() => ({}))
    if (res.status === 503 || res.status === 500 || res.status === 429) { console.error('moderate gemini', res.status, model); continue }
    if (!res.ok) { console.error('moderate gemini', res.status, out.error?.message); return { busy: true } }
    if (out.promptFeedback?.blockReason) return { held: `The AI would not review this listing (${out.promptFeedback.blockReason})` }
    const cand = out.candidates?.[0]
    if (['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY'].includes(cand?.finishReason)) {
      return { held: `The AI would not review this listing (${cand.finishReason})` }
    }
    const text = (cand?.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('')
    try {
      const v = Verdict.safeParse(JSON.parse(text))
      if (v.success) return v.data
    } catch {}
    console.error('moderate gemini bad verdict', cand?.finishReason)
    return { busy: true }
  }
  return { busy: true }
}

export async function POST(request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !provider()) {
    console.error('moderate-listing: SUPABASE_SERVICE_ROLE_KEY or AI key missing')
    return json(200, { status: 'checking' })
  }
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'Sign in first.' })
  let body
  try { body = await request.json() } catch { return json(400, { error: 'Invalid request.' }) }
  if (typeof body.listing_id !== 'string') return json(400, { error: 'Invalid request.' })

  const supabase = db()
  const { data: auth } = await supabase.auth.getUser(token)
  if (!auth?.user) return json(401, { error: 'Your session has expired. Sign in again.' })

  const { data: listing, error } = await supabase.from('listings').select('*').eq('id', body.listing_id).single()
  if (error || !listing) return json(404, { error: 'Listing not found.' })
  if (listing.user_id !== auth.user.id) return json(403, { error: 'Not your listing.' })
  if (listing.moderation_status !== 'checking') return json(200, { status: listing.moderation_status || 'approved' })

  const { photos, unchecked } = await loadPhotos(listing.images)
  const check = provider() === 'claude' ? checkWithClaude : checkWithGemini
  // Every batch is checked; one bad photo is enough.
  const verdict = { adult: false, prohibited: false, scam: false, reasons: [] }
  for (const group of batches(photos)) {
    const v = await check(listing, group)
    if (v.busy) return json(200, { status: 'checking' })
    if (v.held) { verdict.held = v.held; break }
    verdict.adult ||= v.adult
    verdict.prohibited ||= v.prohibited
    verdict.scam ||= v.scam
    if (v.adult || v.prohibited || v.scam) verdict.reasons.push(v.reason)
    if (v.adult) break
  }
  verdict.reason = verdict.reasons.join(' ')
  if (!verdict.held && !verdict.adult && unchecked) verdict.held = `${unchecked} photo(s) could not be checked`

  let status = 'approved', reason = null
  if (verdict.held) {
    status = 'pending'; reason = verdict.held
  } else if (verdict.adult) {
    status = 'blocked'; reason = `Adult content (AI photo check): ${verdict.reason}`.slice(0, 300)
  } else if (verdict.prohibited || verdict.scam) {
    status = 'pending'; reason = `${verdict.prohibited ? 'Prohibited item' : 'Possible scam'} (AI check): ${verdict.reason}`.slice(0, 300)
  }

  // Only move on from "checking": if the seller edited it meanwhile, that edit decides.
  const { error: upErr } = await supabase.from('listings')
    .update({ moderation_status: status, moderation_reason: reason })
    .eq('id', listing.id).eq('moderation_status', 'checking')
  if (upErr) { console.error('moderate update', upErr.message); return json(200, { status: 'checking' }) }

  if (status === 'blocked') {
    const { error: banErr } = await supabase.rpc('moderation_ban_internal', { target: listing.user_id, why: reason, listing })
    if (banErr) console.error('moderate ban', banErr.message)
  }
  return json(200, { status })
}
