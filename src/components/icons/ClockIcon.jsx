import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: 360 } }

export default function ClockIcon(props) {
  return (
    <AnimatedIcon fi="rr-clock" variants={VARIANTS} transition={{ duration: 0.5, ease: 'easeInOut' }} {...props} />
  )
}
