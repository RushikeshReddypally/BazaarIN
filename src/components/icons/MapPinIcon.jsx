import { forwardRef } from 'react'
import AnimatedIcon from './AnimatedIcon'

const PIN_VARIANTS = {
  normal: { y: 0 },
  animate: {
    y: [0, -5, -3],
    transition: { duration: 0.5, times: [0, 0.6, 1] },
  },
}

// Outline pin, or solid red when `filled`.
const MapPinIcon = forwardRef(({ filled = false, ...props }, ref) => (
  <AnimatedIcon
    ref={ref}
    fi={filled ? 'sr-marker' : 'rr-marker'}
    color={filled ? '#e8473f' : undefined}
    variants={PIN_VARIANTS}
    {...props}
  />
))

MapPinIcon.displayName = 'MapPinIcon'

export default MapPinIcon
