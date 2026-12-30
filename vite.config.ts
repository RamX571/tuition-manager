import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

export default defineConfig({
  base: '/tuition-manager/',
  plugins: [
    react(),
    {
      name: 'tuition-offline-shell',
      apply: 'build',
      writeBundle({ dir }) {
        const worker = dir + '/sw.js'
        const files = readdirSync(dir!, { recursive: true, withFileTypes: true })
          .filter((e) => e.isFile())
          .map((e) => (e.parentPath + '/' + e.name).slice(dir!.length + 1))
          .filter((f) => f !== 'sw.js')
          .sort()
        const hash = createHash('sha256')
        for (const file of [...files, 'sw.js']) hash.update(file).update(readFileSync(dir + '/' + file))
        const template = readFileSync(worker, 'utf8')
        writeFileSync(
          worker,
          template
            .replace("['__ASSETS__']", JSON.stringify(['./', ...files]))
            .replace('__VERSION__', hash.digest('hex').slice(0, 16)),
        )
      },
    },
  ],
  server: { host: '0.0.0.0', port: 5173 },
})
