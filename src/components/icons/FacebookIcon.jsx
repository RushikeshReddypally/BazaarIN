import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: [0, -10, 10, 0] } }

export default function FacebookIcon(props) {
  return (
    <AnimatedIcon fi="brands-facebook" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
