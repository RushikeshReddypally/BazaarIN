import { motion } from 'motion/react'

// Pops in on mount — used for "selected" checkmarks, not hover-driven.
export default function CheckIcon({ size = 13, color = 'currentColor', className }) {
  return (
    <motion.i
      aria-hidden="true"
      className={`fi fi-rr-check${className ? ' ' + className : ''}`}
      style={{ fontSize: size, width: size, height: size, color }}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 20 }}
    />
  )
}
