import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1, rotate: 0 }, animate: { scale: [1, 1.15, 1], rotate: [0, -5, 5, 0] } }

export default function VerifiedShieldIcon(props) {
  return (
    <AnimatedIcon fi="rr-shield-check" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
