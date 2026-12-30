import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const assets = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
  .map((e) => e.parentPath.slice(4).replace(/^\//, '') + (e.parentPath === 'dist' ? '' : '/') + e.name)
  .sort()
const worker = readFileSync('scripts/worker.js', 'utf8')
const version = createHash('sha256').update(worker)
for (const file of assets) version.update(file).update(readFileSync('dist/' + file))
const key = 'tuition-manager-' + version.digest('hex').slice(0, 16)
writeFileSync(
  'dist/sw.js',
  'const assets=' +
    JSON.stringify(['./', ...assets]) +
    ';\nconst key=' +
    JSON.stringify(key) +
    ';\n' +
    worker,
)
