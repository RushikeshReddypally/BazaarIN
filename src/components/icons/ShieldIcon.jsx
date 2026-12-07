import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1 }, animate: { scale: [1, 1.15, 1] } }

export default function ShieldIcon(props) {
  return (
    <AnimatedIcon fi="rr-shield" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
