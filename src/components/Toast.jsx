import { useApp } from '../context/AppContext'
import Fi, { TOAST_ICONS } from './icons/Fi'

export default function Toast() {
  const { toast } = useApp()

  return (
    <div id="toast" className={toast.show ? 'show' : ''} role="status" aria-live="polite">
      <div className="ti"><Fi icon={TOAST_ICONS[toast.icon] || toast.icon} size={12} /></div>
      {toast.msg}
    </div>
  )
}
