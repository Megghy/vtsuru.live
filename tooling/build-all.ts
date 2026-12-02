import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkBudgets } from './check-budgets'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Studio writes to dist/ root with emptyOutDir:true, so it must build first.
const buildOrder = [
  '@vtsuru/app-studio',
  '@vtsuru/app-obs',
  '@vtsuru/app-public-page',
  '@vtsuru/app-desktop',
] as const

rmSync(path.join(repoRoot, 'dist'), { recursive: true, force: true })

for (const pkg of buildOrder) {
  console.log(`\n[build-all] Building ${pkg} ...`)
  const result = spawnSync('bun', ['--filter', pkg, 'build'], {
    cwd: repoRoot,
    stdio: 'inherit',
  })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

console.log('\n[build-all] Running bundle budget & host isolation checks ...')
checkBudgets(path.join(repoRoot, 'dist'))
