// Bundle-size budget for the production build (run after `npm run build`).
// Fails when the startup bundle or any lazily loaded chunk grows past its gzip budget, so a heavy
// dependency can't slip into the app unnoticed. Raise a budget deliberately, in the same commit.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const BUDGET_KB = {
  entry: 160, // code needed to show the first screen
  chunk: 160, // each lazily loaded chunk (e.g. the spreadsheet importer, the ZXing scanner fallback)
  css: 15,
}

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const assets = join(dist, 'assets')
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const entry = html.match(/<script[^>]+src="[^"]*\/assets\/([^"]+\.js)"/)?.[1]
if (!entry) throw new Error('Entry script not found in dist/index.html')

const kb = (file) => gzipSync(readFileSync(join(assets, file))).length / 1024
let failed = false
const rows = readdirSync(assets)
  .filter((f) => f.endsWith('.js') || f.endsWith('.css'))
  .map((f) => {
    const kind = f.endsWith('.css') ? 'css' : f === entry ? 'entry' : 'chunk'
    const size = kb(f)
    const over = size > BUDGET_KB[kind]
    failed ||= over
    return { file: f, kind, 'gzip kB': size.toFixed(1), 'budget kB': BUDGET_KB[kind], status: over ? 'OVER BUDGET' : 'ok' }
  })
  .sort((a, b) => b['gzip kB'] - a['gzip kB'])

console.table(rows)
if (failed) {
  console.error('Bundle budget exceeded – lazy-load the new dependency or raise the budget on purpose.')
  process.exit(1)
}
