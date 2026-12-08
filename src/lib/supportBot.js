// Sends the chat so far to /api/support-bot and returns
// { reply, buttons, listings }. Throws an Error whose message is safe to show.
export async function askSupportBot(messages, context) {
  let res
  try {
    res = await fetch('/api/support-bot', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        context,
      }),
    })
  } catch {
    throw new Error('Could not reach the assistant. Check your connection.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'The assistant is not available right now.')
  return body
}
