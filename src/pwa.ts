import { useEffect, useState } from 'react'
type Installer = Event & { prompt: () => Promise<unknown> }
let prompt: Installer | undefined
let ready = false,
  update = false
const change = () => window.dispatchEvent(new Event('pwaChange'))
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  prompt = e as Installer
  change()
})
window.addEventListener('appinstalled', () => {
  prompt = undefined
  change()
})
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL })
    .then((reg) => {
      function check() {
        update = !!reg.waiting
        change()
      }
      check()
      reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', check))
      return navigator.serviceWorker.ready
    })
    .then(async (reg) => {
      // An older worker may still control the tab during an upgrade.
      const worker = reg.active
      if (!worker) return
      const channel = new MessageChannel()
      channel.port1.onmessage = (e) => {
        ready = e.data === 'ready'
        change()
        channel.port1.close()
      }
      worker.postMessage('check-cache', [channel.port2])
    })
    .catch(() => {
      ready = false
      change()
    })
}
export function usePwa() {
  const [, tick] = useState(0)
  useEffect(() => {
    const refresh = () => tick((t) => t + 1)
    window.addEventListener('pwaChange', refresh)
    return () => window.removeEventListener('pwaChange', refresh)
  }, [])
  return {
    ready,
    update,
    install: prompt
      ? async () => {
          await prompt?.prompt()
          prompt = undefined
          change()
        }
      : undefined,
  }
}
