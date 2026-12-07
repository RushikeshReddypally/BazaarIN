import AnimatedIcon from './AnimatedIcon'

const VARIANTS = { normal: { x: 0 }, animate: { x: [0, 3, 0] } }

export default function SignOutIcon(props) {
  return (
    <AnimatedIcon fi="rr-sign-out-alt" variants={VARIANTS} transition={{ duration: 0.35 }} {...props} />
  )
}
