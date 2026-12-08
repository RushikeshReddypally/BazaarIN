import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { askSupportBot, supportBotAvailable } from '../lib/supportBot'
import { formatPrice } from '../utils/format'
import Fi from './icons/Fi'

const STORE_KEY = 'bt_support_chat'
const GREETING = {
  role: 'assistant',
  content: "Hi! I'm the BazaarTrade Assistant. Ask me anything about buying, selling or staying safe here.",
}
const STARTERS = [
  'How do I post an ad?',
  'Find a used phone under ₹15,000',
  'How do I contact a seller safely?',
  'How do I get the verified badge?',
]

function loadChat() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORE_KEY))
    if (Array.isArray(saved) && saved.length) return saved
  } catch { /* ignore */ }
  return [GREETING]
}

// Floating help chat, available on every page. Chats last for the browser
// tab's session; nothing is stored on the server.
export default function SupportBot() {
  const app = useApp()
  const { user, activeLocation, activeCategory } = app
  const [open, setOpen] = useState(false)
  const [chat, setChat] = useState(loadChat)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [available, setAvailable] = useState(false)
  const chatId = useRef(0)
  const endRef = useRef(null)
  const inputRef = useRef(null)

  // Show the Help button only when the server has an AI key configured.
  useEffect(() => { supportBotAvailable().then(setAvailable) }, [])

  useEffect(() => {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(chat.slice(-30))) } catch { /* ignore */ }
  }, [chat])
  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ block: 'end' })
      inputRef.current?.focus()
    }
  }, [open, chat, busy])

  async function send(text) {
    const q = text.trim()
    if (!q || busy) return
    const next = [...chat, { role: 'user', content: q }]
    const id = chatId.current
    setChat(next)
    setInput('')
    setBusy(true)
    try {
      // The greeting is UI only; the server wants the chat to start with the user.
      const history = next.filter(m => m !== GREETING && !m.error)
      const res = await askSupportBot(history, {
        signedIn: !!user, city: activeLocation, category: activeCategory,
      })
      if (id !== chatId.current) return // chat was ended meanwhile
      setChat(c => [...c, { role: 'assistant', content: res.reply, buttons: res.buttons, listings: res.listings }])
    } catch (err) {
      if (id !== chatId.current) return
      setChat(c => [...c, { role: 'assistant', content: err.message, error: true }])
    } finally {
      if (id === chatId.current) setBusy(false)
    }
  }

  // Signed-out users go through sign-in first, then land on the screen.
  function needsSignIn(fn) {
    if (user) return fn()
    app.setPendingAction(() => fn)
    app.setLoginOpen(true)
  }

  function runAction(b) {
    setOpen(window.innerWidth > 640) // keep the chat beside the screen on desktop
    switch (b.action) {
      case 'sign_in': return user ? app.setProfileOpen(true) : app.setLoginOpen(true)
      case 'post_ad': return needsSignIn(() => app.setPostOpen(true))
      case 'my_ads': return needsSignIn(() => app.setMyAdsOpen(true))
      case 'messages': return needsSignIn(() => app.setMessagesOpen(true))
      case 'notifications': return needsSignIn(() => app.setNotifOpen(true))
      case 'favourites': return needsSignIn(() => app.setFavouritesOpen(true))
      case 'cart': return app.setCartOpen(true)
      case 'profile': return needsSignIn(() => { app.setProfileTab('basic'); app.setProfileOpen(true) })
      case 'profile_addresses': return needsSignIn(() => { app.setProfileTab('addresses'); app.setProfileOpen(true) })
      case 'profile_security': return needsSignIn(() => { app.setProfileTab('security'); app.setProfileOpen(true) })
      case 'open_page': return b.page && app.setActiveContentPage(b.page)
      case 'browse':
        app.setActiveListing(null)
        if (b.category) app.setActiveCategory(b.category)
        if (b.city) app.setActiveLocation(b.city)
        return setTimeout(() => document.getElementById('listings')?.scrollIntoView({ behavior: 'smooth' }), 50)
      default:
    }
  }

  function openListing(l) {
    setOpen(window.innerWidth > 640)
    app.setActiveListing({ id: l.id, title: l.title, category: l.category, location: l.location, price: l.price, images: l.image ? [l.image] : [] })
  }

  // Ending clears the chat and closes the window; a reply still on its way
  // is dropped (see chatId in send).
  function endChat() {
    chatId.current++
    setChat([GREETING])
    setInput('')
    setBusy(false)
    setConfirmEnd(false)
    setOpen(false)
  }

  const hasChat = chat.length > 1
  const showStarters = !hasChat && !busy

  if (!available) return null

  return (
    <>
      {!open && (
        <button className="sb-launch" onClick={() => setOpen(true)} aria-label="Open help chat">
          <Fi icon="rr-headset" size={22} />
          <span className="sb-launch-label">Help</span>
          {hasChat && <span className="sb-launch-dot" title="Chat in progress" />}
        </button>
      )}

      {open && (
        <div className="sb-panel" role="dialog" aria-label="BazaarTrade Assistant">
          <div className="sb-head">
            <div className="sb-avatar"><Fi icon="rr-headset" size={17} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="sb-title">BazaarTrade Help</div>
              <div className="sb-sub">AI assistant · may make mistakes</div>
            </div>
            <button className="sb-icon-btn" onClick={() => setOpen(false)} title="Minimise (keeps your chat)" aria-label="Minimise">
              <Fi icon="rr-minus" size={13} />
            </button>
            <button className="sb-icon-btn" onClick={() => (hasChat ? setConfirmEnd(true) : setOpen(false))} title="End chat" aria-label="End chat">
              <Fi icon="rr-cross" size={12} />
            </button>
          </div>

          {confirmEnd && (
            <div className="sb-confirm" role="alertdialog" aria-labelledby="sb-confirm-title" onKeyDown={e => e.key === "Escape" && setConfirmEnd(false)}>
              <div className="sb-confirm-card">
                <div className="sb-confirm-icon"><Fi icon="rr-comment-xmark" size={20} /></div>
                <div id="sb-confirm-title" className="sb-confirm-title">End this chat?</div>
                <p className="sb-confirm-text">Your conversation will be cleared. To keep it, use <Fi icon="rr-minus" size={10} /> to minimise instead.</p>
                <div className="sb-confirm-btns">
                  <button className="sb-btn-ghost" onClick={() => setConfirmEnd(false)} autoFocus>Keep chatting</button>
                  <button className="sb-btn-danger" onClick={endChat}>End chat</button>
                </div>
              </div>
            </div>
          )}

          <div className="sb-body">
            {chat.map((m, i) => (
              <div key={i} className={`sb-msg ${m.role === 'user' ? 'sb-out' : 'sb-in'}${m.error ? ' sb-err' : ''}`}>
                <div className="sb-bubble">{m.content}</div>
                {m.listings?.length > 0 && (
                  <div className="sb-cards">
                    {m.listings.map(l => (
                      <button key={l.id} className="sb-card" onClick={() => openListing(l)}>
                        <div className="sb-card-img">
                          {l.image ? <img src={l.image} alt="" loading="lazy" /> : <Fi icon="rr-picture" size={18} />}
                        </div>
                        <div className="sb-card-body">
                          <div className="sb-card-title">{l.title}</div>
                          <div className="sb-card-price">{formatPrice(Number(l.price) || 0)}</div>
                          {l.location && <div className="sb-card-loc"><Fi icon="rr-marker" size={10} /> {l.location}</div>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {m.buttons?.length > 0 && (
                  <div className="sb-actions">
                    {m.buttons.map((b, j) => (
                      <button key={j} className="sb-action" onClick={() => runAction(b)}>
                        {b.label} <Fi icon="rr-angle-right" size={10} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {showStarters && (
              <div className="sb-starters">
                {STARTERS.map(s => <button key={s} className="sb-starter" onClick={() => send(s)}>{s}</button>)}
              </div>
            )}
            {busy && <div className="sb-msg sb-in"><div className="sb-bubble sb-typing"><span /><span /><span /></div></div>}
            <div ref={endRef} />
          </div>

          <form className="sb-input-row" onSubmit={e => { e.preventDefault(); send(input) }}>
            <input
              ref={inputRef}
              className="sb-input"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask about buying, selling, safety…"
              maxLength={800}
              disabled={busy}
            />
            <button className="sb-send" type="submit" disabled={busy || !input.trim()} aria-label="Send">
              <Fi icon="rr-paper-plane" size={16} />
            </button>
          </form>
          <div className="sb-privacy">
            <Fi icon="rr-shield-check" size={11} /> Never share OTPs, Aadhaar or bank details here.
          </div>
        </div>
      )}
    </>
  )
}
