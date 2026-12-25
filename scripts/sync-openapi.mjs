import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const backendDir = process.env.VTSURU_BACKEND_DIR
  ? resolve(process.env.VTSURU_BACKEND_DIR)
  : resolve(root, '..', 'VTsuru')
const exportTestProj = resolve(backendDir, 'VTsuru.Tests', 'VTsuru.Tests.csproj')

const args = new Set(process.argv.slice(2))
const ifAvailable = args.has('--if-available')
const shouldStage = args.has('--stage')

function run(command, cmdArgs, options = {}) {
  const res = spawnSync(command, cmdArgs, {
    cwd: root,
    stdio: 'inherit',
    ...options,
  })
  return res.status ?? 1
}

if (!existsSync(exportTestProj)) {
  if (ifAvailable) {
    process.exit(0)
  }
  console.error(`[api:sync] 未找到后端测试项目：${exportTestProj}`)
  process.exit(1)
}

console.log('[api:sync] 正在从 ../VTsuru 导出最新 openapi.json ...')
const exportStatus = run('dotnet', [
  'test',
  exportTestProj,
  '--filter',
  'FullyQualifiedName~OpenApiExportTests',
  '--verbosity',
  'minimal',
])
if (exportStatus !== 0) {
  process.exit(exportStatus)
}

console.log('[api:sync] 正在同步生成 src/api/generated ...')
const genStatus = run('bun', ['run', 'api:gen'])
if (genStatus !== 0) {
  process.exit(genStatus)
}

if (shouldStage) {
  const stageStatus = run('git', ['add', '-A', '--', 'openapi.json', 'src/api/generated'])
  if (stageStatus !== 0) {
    process.exit(stageStatus)
  }
  console.log('[api:sync] 已自动暂存 openapi.json 与 src/api/generated')
}
