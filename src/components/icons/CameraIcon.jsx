import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1 }, animate: { scale: [1, 1.12, 1] } }

export default function CameraIcon(props) {
  return (
    <AnimatedIcon fi="rr-camera" variants={VARIANTS} transition={{ duration: 0.3 }} {...props} />
  )
}
