import { forwardRef } from 'react'
import AnimatedIcon from './AnimatedIcon'

const CHAT_VARIANTS = {
  normal: { scale: 1, rotate: 0 },
  animate: {
    scale: 1.05,
    rotate: [0, -7, 7, 0],
    transition: {
      rotate: { duration: 0.5, ease: 'easeInOut' },
      scale: { type: 'spring', stiffness: 400, damping: 10 },
    },
  },
}

const ChatIcon = forwardRef((props, ref) => (
  <AnimatedIcon ref={ref} fi="rr-comment" variants={CHAT_VARIANTS} {...props} />
))

ChatIcon.displayName = 'ChatIcon'

export default ChatIcon
