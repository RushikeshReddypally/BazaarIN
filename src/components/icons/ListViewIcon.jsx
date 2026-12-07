import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1 }, animate: { scale: [1, 1.1, 1] } }

export default function ListViewIcon(props) {
  return (
    <AnimatedIcon fi="rr-list" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
