import { createAppViteConfig } from '../../tooling/vite.shared.ts'

export default createAppViteConfig({
  host: 'desktop',
  base: '/client/',
  outDir: 'dist/client',
  port: 5203,
  enableUno: true,
})
