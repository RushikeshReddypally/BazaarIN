import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { x: 0, y: 0 }, animate: { x: [0, 4, 0], y: [0, -3, 0] } }

export default function SendIcon(props) {
  return (
    <AnimatedIcon fi="rr-paper-plane" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
