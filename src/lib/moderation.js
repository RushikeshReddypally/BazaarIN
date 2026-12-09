import { supabase } from './supabase'

// Asks the server to AI-check a listing's photos. Returns the listing's status:
// 'approved' | 'checking' | 'pending' | 'blocked'. Never throws: if the check
// can't run, the listing simply waits for the admin.
export async function checkListing(listingId) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return 'checking'
    const res = await fetch('/api/moderate-listing', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ listing_id: listingId }),
    })
    const body = await res.json().catch(() => ({}))
    return body.status || 'checking'
  } catch {
    return 'checking'
  }
}

// What the seller is told after posting or editing, by status.
export const STATUS_MESSAGE = {
  approved: ['Ad posted successfully!', 'success'],
  checking: ['Ad posted. It will appear once our safety check finishes.', 'success'],
  pending: ['Ad submitted. It will appear after a quick review by our team.', 'warning'],
  blocked: ['This ad breaks our rules and was not published.', 'error'],
}

// Labels for My Ads.
export const STATUS_LABEL = {
  checking: { text: 'Checking', color: '#2563eb', bg: '#eff6ff' },
  pending: { text: 'Under review', color: '#b45309', bg: '#fffbeb' },
  blocked: { text: 'Removed', color: '#b91c1c', bg: '#fef2f2' },
}

export const REPORT_REASONS = [
  ['scam', 'Scam or fraud'],
  ['adult', 'Adult or sexual content'],
  ['prohibited', 'Illegal or banned item'],
  ['wrong_category', 'Wrong category or spam'],
  ['other', 'Something else'],
]

// Throws an Error whose message is safe to show.
export async function reportListing(listingId, reason, details) {
  const { error } = await supabase.from('listing_reports').insert({
    listing_id: listingId,
    reason,
    details: details?.trim() ? details.trim().slice(0, 500) : null,
  })
  if (!error) return
  if (error.code === '23505') throw new Error('You have already reported this ad. Thank you.')
  throw new Error('Could not send the report. Please try again.')
}
