import { spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const hosts = [
  { name: 'obs', pkg: '@vtsuru/app-obs', port: 5201 },
  { name: 'public-page', pkg: '@vtsuru/app-public-page', port: 5202 },
  { name: 'desktop', pkg: '@vtsuru/app-desktop', port: 5203 },
  { name: 'studio', pkg: '@vtsuru/app-studio', port: 5200 },
] as const

const children: ChildProcess[] = []

function shutdown(code = 0): void {
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM')
    }
  }
  process.exit(code)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

console.log('[dev] Starting all 4 hosts behind unified gateway http://localhost:5200')
console.log('      /            -> studio (:5200)')
console.log('      /obs/*       -> obs (:5201)')
console.log('      /@:id        -> public-page (:5202)')
console.log('      /client/*    -> desktop (:5203)\n')

for (const host of hosts) {
  const child = spawn('bun', ['run', '--filter', host.pkg, 'dev'], {
    cwd: repoRoot,
    stdio: 'inherit',
  })
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[dev] ${host.name} exited with code ${code}`)
      shutdown(code)
    }
  })
  children.push(child)
}
