import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { scale: 1, rotate: 0 }, animate: { scale: [1, 1.2, 1], rotate: [0, 90] } }

export default function GpsIcon(props) {
  return (
    <AnimatedIcon fi="rr-location-crosshairs" variants={VARIANTS} transition={{ duration: 0.5, ease: 'easeInOut' }} {...props} />
  )
}
