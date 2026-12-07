import { forwardRef } from 'react'
import AnimatedIcon from './AnimatedIcon'

const BADGE_VARIANTS = {
  normal: { scale: 1, rotate: 0 },
  animate: { scale: [1, 1.15, 1], rotate: [0, 15, 0] },
}

const VerifiedBadgeIcon = forwardRef(({ size = 22, ...props }, ref) => (
  <AnimatedIcon ref={ref} fi="sr-badge-check" color="#1d4ed8" size={size} variants={BADGE_VARIANTS} transition={{ duration: 0.5, ease: 'easeInOut' }} {...props} />
))

VerifiedBadgeIcon.displayName = 'VerifiedBadgeIcon'

export default VerifiedBadgeIcon
