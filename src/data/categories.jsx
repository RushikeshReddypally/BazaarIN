import AnimatedIcon from '../components/icons/AnimatedIcon'

export const categories = [
  { id: 'all',          label: 'All' },
  { id: 'vehicles',     label: 'Cars' },
  { id: 'bikes',        label: 'Bikes' },
  { id: 'mobiles',      label: 'Mobiles' },
  { id: 'electronics',  label: 'Electronics' },
  { id: 'property',     label: 'Property' },
  { id: 'furniture',    label: 'Furniture' },
  { id: 'fashion',      label: 'Fashion' },
  { id: 'books',        label: 'Books' },
  { id: 'sports',       label: 'Sports' },
  { id: 'pets',         label: 'Pets' },
  { id: 'gaming',       label: 'Gaming' },
  { id: 'services',     label: 'Services' },
  { id: 'kids',         label: 'Kids' },
]

const bounceY = { normal: { y: 0 }, animate: { y: [0, -3, 0] } }
const scalePulse = { normal: { scale: 1 }, animate: { scale: [1, 1.15, 1] } }
const wiggle = { normal: { rotate: 0 }, animate: { rotate: [0, -8, 8, 0] } }
const shakeX = { normal: { x: 0 }, animate: { x: [0, -2, 2, -2, 0] } }
const spin = { normal: { rotate: 0 }, animate: { rotate: 360 } }

export const categoryIcons = {
  all: (props) => <AnimatedIcon fi="rr-apps" variants={scalePulse} transition={{ duration: 0.35 }} {...props} />,
  vehicles: (props) => <AnimatedIcon fi="rr-car-side" variants={shakeX} transition={{ duration: 0.4 }} {...props} />,
  bikes: (props) => <AnimatedIcon fi="rr-motorcycle" variants={bounceY} transition={{ duration: 0.4 }} {...props} />,
  mobiles: (props) => <AnimatedIcon fi="rr-mobile-notch" variants={wiggle} transition={{ duration: 0.4 }} {...props} />,
  electronics: (props) => <AnimatedIcon fi="rr-laptop" variants={scalePulse} transition={{ duration: 0.35 }} {...props} />,
  property: (props) => <AnimatedIcon fi="rr-home" variants={bounceY} transition={{ duration: 0.4 }} {...props} />,
  furniture: (props) => <AnimatedIcon fi="rr-couch" variants={scalePulse} transition={{ duration: 0.35 }} {...props} />,
  fashion: (props) => <AnimatedIcon fi="rr-shirt-long-sleeve" variants={wiggle} transition={{ duration: 0.4 }} {...props} />,
  books: (props) => <AnimatedIcon fi="rr-book-alt" variants={scalePulse} transition={{ duration: 0.35 }} {...props} />,
  sports: (props) => <AnimatedIcon fi="rr-football" variants={spin} transition={{ duration: 0.6, ease: 'easeInOut' }} {...props} />,
  pets: (props) => <AnimatedIcon fi="rr-paw" variants={bounceY} transition={{ duration: 0.4 }} {...props} />,
  gaming: (props) => <AnimatedIcon fi="rr-gamepad" variants={shakeX} transition={{ duration: 0.35 }} {...props} />,
  services: (props) => <AnimatedIcon fi="rr-wrench-alt" variants={wiggle} transition={{ duration: 0.4 }} {...props} />,
  kids: (props) => <AnimatedIcon fi="rr-baby-carriage" variants={scalePulse} transition={{ duration: 0.35 }} {...props} />,
}
