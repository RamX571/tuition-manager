import { House, Users, Plus, Wallet, Settings } from 'lucide-react'
import { useApp } from './shared'

export function BottomNav({ tab }: { tab: string }) {
  const { show, go } = useApp()
  return (
    <nav aria-label="Main destinations">
      {['Home', 'Students', 'Add', 'Collection', 'Settings'].map((label, i) => {
        const Icon = [House, Users, Plus, Wallet, Settings][i]
        return (
          <button
            key={label}
            aria-label={i === 2 ? 'Add student' : label}
            className={i === 2 ? 'plus' : ''}
            aria-current={tab === label.toLowerCase() ? 'page' : undefined}
            onClick={() => (i === 2 ? show({ kind: 'student' }) : go(label.toLowerCase()))}
          >
            <span>
              <Icon size={i === 2 ? 36 : 24} />
            </span>
            {label}
          </button>
        )
      })}
    </nav>
  )
}
