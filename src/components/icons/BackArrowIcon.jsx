import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { x: 0 }, animate: { x: [0, -3, 0] } }

export default function BackArrowIcon(props) {
  return (
    <AnimatedIcon fi="rr-arrow-left" variants={VARIANTS} transition={{ duration: 0.3 }} {...props} />
  )
}
