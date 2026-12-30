import { House, Users, Plus, Wallet, Settings } from 'lucide-react'
import { useApp } from './ui'
export function BottomNav() {
  const { route, go, open } = useApp()
  const active = route.startsWith('student')
    ? 'students'
    : /^(history|receipt|collection)/.test(route)
      ? 'collection'
      : route === 'backup'
        ? 'settings'
        : /^(pending|notifications)/.test(route)
          ? 'home'
          : route
  return (
    <nav className="dock" aria-label="Main">
      {(
        [
          ['home', 'Home', House],
          ['students', 'Students', Users],
          ['add', 'Add', Plus],
          ['collection', 'Collection', Wallet],
          ['settings', 'Settings', Settings],
        ] as const
      ).map(([path, name, Icon]) =>
        path === 'add' ? (
          <button
            key={path}
            className="add"
            aria-label="Add student"
            onClick={() => open({ kind: 'add' })}
          >
            <span>
              <Icon size={32} />
            </span>
            Add
          </button>
        ) : (
          <button
            key={path}
            aria-current={path === active ? 'page' : undefined}
            onClick={() => go(path)}
          >
            <Icon />
            {name}
          </button>
        ),
      )}
    </nav>
  )
}
