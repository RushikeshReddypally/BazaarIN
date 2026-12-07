import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { y: 0 }, animate: { y: [0, -4, 0] } }

export default function UploadIcon(props) {
  return (
    <AnimatedIcon fi="rr-upload" variants={VARIANTS} transition={{ duration: 0.4 }} {...props} />
  )
}
