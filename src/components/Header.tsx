import { Bell, BookOpen, ChevronLeft } from 'lucide-react'
import { fmt } from '../utils/feeCalculations'
import { useApp } from './shared'

export function Header({ page, id, back }: { page: string; id: number; back: () => void }) {
  const { v, go, show } = useApp()
  const titles: Record<string, string> = {
    students: 'Students',
    collection: 'Collection',
    settings: 'Settings',
    notifications: 'Notifications',
    pending: 'Pending balances',
    backup: 'Backup and restore',
    profile: 'Student profile',
    receipt: 'Receipt',
  }
  return page === 'home' ? (
    <header className="top">
      <span className="brand">
        <BookOpen size={26} />
      </span>
      <div className="grow">
        <h1>Tuition Manager</h1>
        <small>{fmt(v.day, 'full')}</small>
      </div>
      <button
        className="round"
        aria-label={'Notifications, ' + v.unread + ' unread'}
        onClick={() => go('notifications')}
      >
        <Bell />
        {v.unread > 0 && <span className="badge">{v.unread}</span>}
      </button>
    </header>
  ) : (
    <header className="top">
      <button className="round" aria-label="Back" onClick={back}>
        <ChevronLeft />
      </button>
      <h1 className="grow">{titles[page]}</h1>
      {page === 'profile' && v.accounts.some((a) => a.p.id === id) && (
        <button className="link" onClick={() => show({ kind: 'student', id })}>
          Edit
        </button>
      )}
    </header>
  )
}
