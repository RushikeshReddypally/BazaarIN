import { motion } from 'motion/react'

// Rotates based on the `open` prop (dropdown state), not hover.
export default function ChevronIcon({ open, size = 10, className, style }) {
  return (
    <motion.i
      aria-hidden="true"
      className={`fi fi-rr-angle-small-down${className ? ' ' + className : ''}`}
      style={{ fontSize: size, width: size, height: size, ...style }}
      animate={{ rotate: open ? 180 : 0 }}
      transition={{ duration: 0.2 }}
    />
  )
}
