import { motion, useAnimation } from 'motion/react'
import { forwardRef, useCallback, useImperativeHandle, useRef } from 'react'

// Generic hover-animated icon wrapper (forwardRef + imperative start/stop, or
// automatic hover trigger when unused). Pass `variants`/`transition` plus
// either `fi` — a Flaticon UIcon name such as 'rr-comment' (see Fi.jsx) — or,
// for brand logos Flaticon doesn't carry, raw <path>/<circle> SVG children.
const AnimatedIcon = forwardRef(({
  onMouseEnter, onMouseLeave, className, size = 28, fi, color,
  variants, transition, fill = 'none', viewBox = '0 0 24 24',
  stroke = 'currentColor', strokeWidth = '2',
  children, style, ...props
}, ref) => {
  const controls = useAnimation()
  const isControlledRef = useRef(false)

  useImperativeHandle(ref, () => {
    isControlledRef.current = true
    return {
      startAnimation: () => controls.start('animate'),
      stopAnimation: () => controls.start('normal'),
    }
  })

  const handleMouseEnter = useCallback(e => {
    if (isControlledRef.current) onMouseEnter?.(e)
    else controls.start('animate')
  }, [controls, onMouseEnter])

  const handleMouseLeave = useCallback(e => {
    if (isControlledRef.current) onMouseLeave?.(e)
    else controls.start('normal')
  }, [controls, onMouseLeave])

  if (fi) {
    return (
      <div className={className} style={{ lineHeight: 0, ...style }} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} {...props}>
        <motion.i
          aria-hidden="true"
          animate={controls}
          className={`fi fi-${fi}`}
          initial="normal"
          // Callers written for the old SVG icons set colour via `stroke`.
          style={{ fontSize: size, width: size, height: size, color: color ?? (stroke !== 'currentColor' ? stroke : undefined) }}
          transition={transition}
          variants={variants}
        />
      </div>
    )
  }

  return (
    <div className={className} style={{ lineHeight: 0, ...style }} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} {...props}>
      <motion.svg
        animate={controls}
        fill={fill}
        height={size}
        stroke={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
        transition={transition}
        variants={variants}
        viewBox={viewBox}
        width={size}
        xmlns="http://www.w3.org/2000/svg"
      >
        {children}
      </motion.svg>
    </div>
  )
})

AnimatedIcon.displayName = 'AnimatedIcon'

export default AnimatedIcon
