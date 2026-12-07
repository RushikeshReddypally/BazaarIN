import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: [0, -8, 8, -8, 0] } }

export default function DeleteIcon(props) {
  return (
    <AnimatedIcon fi="rr-trash" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
