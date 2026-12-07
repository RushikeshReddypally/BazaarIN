import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: [0, -10, 10, -10, 0] } }

export default function FlagIcon(props) {
  return (
    <AnimatedIcon fi="rr-flag" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
