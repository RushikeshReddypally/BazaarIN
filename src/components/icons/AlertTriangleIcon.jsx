import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: [0, -6, 6, -6, 0] } }

export default function AlertTriangleIcon(props) {
  return (
    <AnimatedIcon fi="rr-triangle-warning" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
