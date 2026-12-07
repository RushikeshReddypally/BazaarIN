import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: [0, -12, 0] } }

export default function TagIcon(props) {
  return (
    <AnimatedIcon fi="rr-label" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
