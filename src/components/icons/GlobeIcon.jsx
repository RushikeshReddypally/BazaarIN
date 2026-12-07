import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { rotate: 0 }, animate: { rotate: 360 } }

export default function GlobeIcon(props) {
  return (
    <AnimatedIcon fi="rr-globe" variants={VARIANTS} transition={{ duration: 0.7, ease: 'easeInOut' }} {...props} />
  )
}
