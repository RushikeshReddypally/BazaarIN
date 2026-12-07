import { motion } from 'motion/react'

// Crossfades between a menu icon and an X, driven by the `open` prop
// (not hover) — used for the mobile menu toggle button.
export default function HamburgerIcon({ open, size = 20, className }) {
  const layer = { position: 'absolute', inset: 0, fontSize: size, width: size, height: size }
  return (
    <span className={className} style={{ position: 'relative', display: 'inline-block', width: size, height: size, lineHeight: 0 }} aria-hidden="true">
      <motion.i
        className="fi fi-rr-menu-burger"
        style={layer}
        animate={{ opacity: open ? 0 : 1, rotate: open ? 90 : 0 }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
      />
      <motion.i
        className="fi fi-rr-cross"
        style={{ ...layer, fontSize: size * 0.85 }}
        animate={{ opacity: open ? 1 : 0, rotate: open ? 0 : -90 }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
      />
    </span>
  )
}
