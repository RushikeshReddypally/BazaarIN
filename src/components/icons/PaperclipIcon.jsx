import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: [0, -15, 15, 0] } }

export default function PaperclipIcon(props) {
  return (
    <AnimatedIcon fi="rr-paperclip-vertical" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
