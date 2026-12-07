import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1 }, animate: { scale: [1, 1.15, 1] } }

export default function CalendarIcon(props) {
  return (
    <AnimatedIcon fi="rr-calendar" variants={VARIANTS} transition={{ duration: 0.3 }} {...props} />
  )
}
