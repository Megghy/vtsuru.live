import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const generated = resolve(root, 'src/api/generated')

function run(command, args) {
  const res = spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: true })
  if (res.status !== 0) {
    process.exit(res.status ?? 1)
  }
}

// 仅清理文件并保留目录壳，避免在 Windows 上整删被 Vite 监听的目录触发 ReadDirectoryChangesW 忙等死循环
function clearFilesKeepingDirs(dir) {
  if (!existsSync(dir)) return
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name)
    if (entry.isDirectory()) {
      clearFilesKeepingDirs(full)
    } else {
      rmSync(full, { force: true })
    }
  }
}

clearFilesKeepingDirs(generated)
run('node', ['./node_modules/orval/dist/bin/orval.mjs'])
run('bun', ['x', 'oxfmt', '--write', 'src/api/generated'])
