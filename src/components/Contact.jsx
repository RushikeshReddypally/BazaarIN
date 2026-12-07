import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import SendIcon from './icons/SendIcon'
import Fi from './icons/Fi'

const contactCards = [
  { icon: 'rr-comments', title: 'In-App Chat',    sub: 'Message sellers directly from any listing', href: '#listings' },
  { icon: 'rr-envelope', title: 'Email Support',  sub: 'support.bazaartrade@gmail.com',              href: 'mailto:support.bazaartrade@gmail.com' },
  { icon: 'rr-shield-check', title: 'Safety Center', sub: 'Tips to trade safely across India',          href: '#' },
]

const emptyForm = { name: '', email: '', subject: '', message: '' }

export default function Contact() {
  const { showToast } = useApp()
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)

  function set(key) {
    return e => setForm(f => ({ ...f, [key]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    const { error } = await supabase.from('contact_messages').insert({
      name: form.name.trim(),
      email: form.email.trim(),
      subject: form.subject.trim(),
      message: form.message.trim(),
    })
    setSubmitting(false)
    if (error) {
      showToast("Couldn't send your message — please try again", 'error')
      return
    }
    showToast("Message sent! We'll reply within 24 hours.", 'mail')
    setForm(emptyForm)
  }

  return (
    <section id="contact" className="section">
      <div className="container">
        <div className="sec-head reveal">
          <h2 className="sec-h"><small>We're here to help</small>Contact Us</h2>
        </div>

        <div className="contact-wrap">
          <div className="contact-left reveal">
            <p className="cl-desc">
              Have a question, a report, or just want to say hi? Our team is available 6 days a week.
            </p>
            <div className="cl-cards">
              {contactCards.map(c => (
                <a key={c.title} href={c.href} className="cl-card">
                  <div className="cl-icon"><Fi icon={c.icon} /></div>
                  <div>
                    <div className="cl-title">{c.title}</div>
                    <div className="cl-sub">{c.sub}</div>
                  </div>
                  <div className="cl-arrow">›</div>
                </a>
              ))}
            </div>
          </div>

          <form className="contact-form reveal reveal-d2" onSubmit={handleSubmit}>
            <div className="cf-title">Send us a message</div>
            <p className="cf-sub">Fill out the form and we'll get back to you within 24 hours.</p>

            <div className="fr-row">
              <div className="fr">
                <label>Name</label>
                <input value={form.name} onChange={set('name')} placeholder="Your name" required />
              </div>
              <div className="fr">
                <label>Email</label>
                <input type="email" value={form.email} onChange={set('email')} placeholder="you@email.com" required />
              </div>
            </div>
            <div className="fr">
              <label>Subject</label>
              <input value={form.subject} onChange={set('subject')} placeholder="How can we help?" required />
            </div>
            <div className="fr">
              <label>Message</label>
              <textarea value={form.message} onChange={set('message')} placeholder="Tell us more…" required />
            </div>

            <button type="submit" className="fr-submit" disabled={submitting} style={{ opacity: submitting ? 0.7 : 1, cursor: submitting ? 'default' : 'pointer' }}>
              {submitting ? 'Sending…' : 'Send Message'}
              <SendIcon size={15} />
            </button>
            <p className="fr-privacy">By submitting, you agree to our <a href="#">Privacy Policy</a></p>
          </form>
        </div>
      </div>
    </section>
  )
}
