import { forwardRef } from 'react'
import AnimatedIcon from './AnimatedIcon'

const HEART_VARIANTS = {
  normal: { scale: 1 },
  animate: { scale: [1, 1.08, 1] },
}

// Outline heart, or solid red when `filled` (saved to wishlist).
const HeartIcon = forwardRef(({ filled = false, ...props }, ref) => (
  <AnimatedIcon
    ref={ref}
    fi={filled ? 'sr-heart' : 'rr-heart'}
    color={filled ? '#e8473f' : undefined}
    variants={HEART_VARIANTS}
    transition={{ duration: 0.45, repeat: 2 }}
    {...props}
  />
))

HeartIcon.displayName = 'HeartIcon'

export default HeartIcon
