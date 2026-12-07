import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1 }, animate: { scale: [1, 1.15, 1] } }

export default function YouTubeIcon(props) {
  return (
    <AnimatedIcon fi="brands-youtube" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
