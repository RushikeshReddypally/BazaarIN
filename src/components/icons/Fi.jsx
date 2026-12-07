// Flaticon UIcon. `icon` is the style-prefixed name: 'rr-comment' (regular
// rounded), 'sr-heart' (solid rounded) or 'brands-facebook'. Browse names at
// https://www.flaticon.com/uicons, then run `npm run icons` so the new glyph is
// added to the subset font in src/assets/flaticon/.
//
// Always write the name as a string literal (or in a lookup table of
// literals) — the icon build script finds names by scanning the source.
export default function Fi({ icon, size, color, className = '', style, title, ...props }) {
  return (
    <i
      className={`fi fi-${icon}${className ? ' ' + className : ''}`}
      style={{ fontSize: size, width: size, height: size, color, ...style }}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      {...props}
    />
  )
}

// Icons for showToast(msg, icon). Pass one of these keys; an unknown value is
// treated as a raw Flaticon name ('rr-…').
export const TOAST_ICONS = {
  success: 'rr-check-circle',
  error: 'rr-cross-circle',
  warning: 'rr-triangle-warning',
  chat: 'rr-comment',
  mail: 'rr-envelope',
  delete: 'rr-trash',
  cart: 'rr-shopping-cart',
  saved: 'sr-heart',
  unsaved: 'rr-heart',
  bye: 'rr-hand-wave',
}
