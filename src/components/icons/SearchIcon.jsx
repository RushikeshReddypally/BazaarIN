import { forwardRef } from 'react'
import AnimatedIcon from './AnimatedIcon'

const SEARCH_VARIANTS = {
  normal: { x: 0, y: 0 },
  animate: { x: [0, 0, -3, 0], y: [0, -4, 0, 0] },
}

const SearchIcon = forwardRef((props, ref) => (
  <AnimatedIcon ref={ref} fi="rr-search" variants={SEARCH_VARIANTS} transition={{ duration: 1, bounce: 0.3 }} {...props} />
))

SearchIcon.displayName = 'SearchIcon'

export default SearchIcon
