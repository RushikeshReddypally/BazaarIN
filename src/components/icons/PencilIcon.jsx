import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: [0, -15, 0] } }

export default function PencilIcon(props) {
  return (
    <AnimatedIcon fi="rr-pencil" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
