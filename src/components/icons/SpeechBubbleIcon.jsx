import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1, rotate: 0 }, animate: { scale: 1.05, rotate: [0, -7, 7, 0] } }

export default function SpeechBubbleIcon(props) {
  return (
    <AnimatedIcon fi="rr-comment-alt" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
