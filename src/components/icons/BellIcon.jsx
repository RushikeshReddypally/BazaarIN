import { forwardRef } from 'react'
import AnimatedIcon from './AnimatedIcon'

const BELL_VARIANTS = {
  normal: { rotate: 0 },
  animate: { rotate: [0, -10, 10, -10, 0] },
}

const BellIcon = forwardRef((props, ref) => (
  <AnimatedIcon ref={ref} fi="rr-bell" variants={BELL_VARIANTS} transition={{ duration: 0.5, ease: 'easeInOut' }} {...props} />
))

BellIcon.displayName = 'BellIcon'

export default BellIcon
