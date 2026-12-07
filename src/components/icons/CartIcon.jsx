import { forwardRef } from 'react'
import AnimatedIcon from './AnimatedIcon'

const CART_VARIANTS = {
  normal: { scale: 1 },
  animate: {
    scale: 1.1,
    y: [0, -5, 0],
    transition: {
      duration: 0.3,
      ease: 'easeInOut',
      y: { repeat: 1, delay: 0.1, duration: 0.4 },
    },
  },
}

const CartIcon = forwardRef((props, ref) => (
  <AnimatedIcon ref={ref} fi="rr-shopping-cart" variants={CART_VARIANTS} transition={{ duration: 0.2 }} {...props} />
))

CartIcon.displayName = 'CartIcon'

export default CartIcon
