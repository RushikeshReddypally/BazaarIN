import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1 }, animate: { scale: [1, 1.12, 1] } }

export default function AdsIcon(props) {
  return (
    <AnimatedIcon fi="rr-rectangle-list" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
