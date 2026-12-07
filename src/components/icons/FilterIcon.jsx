import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { y: 0 }, animate: { y: [0, -2, 0] } }

export default function FilterIcon(props) {
  return (
    <AnimatedIcon fi="rr-filter" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
