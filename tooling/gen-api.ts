import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const generatedDir = path.join(repoRoot, 'packages', 'api', 'src', 'generated')
const isCheck = process.argv.includes('--check')

if (!existsSync(path.join(repoRoot, 'openapi.json'))) {
  console.error('[api:gen] openapi.json not found at repository root')
  process.exit(1)
}

rmSync(generatedDir, { recursive: true, force: true })

const gen = spawnSync('bunx', ['orval', '--config', 'tooling/orval.config.ts'], {
  cwd: repoRoot,
  stdio: 'inherit',
})
if (gen.status !== 0) {
  process.exit(gen.status ?? 1)
}

// Create a clean top-level barrel for @vtsuru/api/generated
const entries = readdirSync(generatedDir, { withFileTypes: true })
const exportLines: string[] = []
for (const entry of entries) {
  if (entry.isDirectory()) {
    const indexPath = path.join(generatedDir, entry.name, 'index.ts')
    if (existsSync(indexPath)) {
      exportLines.push(`export * from './${entry.name}/index'`)
    }
  } else if (entry.isFile() && entry.name.endsWith('.ts') && entry.name !== 'index.ts') {
    const stem = entry.name.slice(0, -3)
    exportLines.push(`export * from './${stem}'`)
  }
}
exportLines.sort()
writeFileSync(path.join(generatedDir, 'index.ts'), `${exportLines.join('\n')}\n`, 'utf8')

if (isCheck) {
  const diff = spawnSync('git', ['status', '--porcelain', '--', 'packages/api/src/generated'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  if (diff.stdout.trim().length > 0) {
    console.error('[api:check] Generated API files are out of sync. Run `bun run api:gen`.')
    process.exit(1)
  }
}

console.log('[api:gen] Generated OpenAPI client successfully.')
