// vite.config.ts

import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import UnoCSS from 'unocss/vite'
import Components from 'unplugin-vue-components/vite'
import Markdown from 'unplugin-vue-markdown/vite'
import { defineConfig } from 'vite'
import svgLoader from 'vite-svg-loader'

import { customHtmlSandboxLibsPlugin } from './scripts/customHtmlSandboxLibsPlugin.ts'
import { docsFrontmatterMetaPlugin, setupDocsMarkdown } from './scripts/docsMarkdownSetup.ts'
import { frontendVersionPlugin, resolveFrontendBuildVersion } from './scripts/frontendVersionPlugin.ts'
import unoConfig from './uno.config.ts'

const buildVersion = resolveFrontendBuildVersion()

// 自定义SVGO插件，删除所有名称以sodipodi:和inkscape:开头的元素
const removeSodipodiInkscape = {
  name: 'removeSodipodiInkscape',
  description: '删除所有名称以sodipodi:和inkscape:开头的元素',
  fn: () => {
    return {
      element: {
        enter: (node: any, parentNode: any) => {
          // 检查元素名称是否以sodipodi:或inkscape:开头
          if (node.name && (node.name.startsWith('sodipodi:') || node.name.startsWith('inkscape:'))) {
            // 从父节点的children数组中过滤掉当前节点
            parentNode.children = parentNode.children.filter((child: any) => child !== node)
          }
        },
      },
    }
  },
}

export default defineConfig({
  appType: 'spa',
  plugins: [
    frontendVersionPlugin(buildVersion),
    docsFrontmatterMetaPlugin(),
    customHtmlSandboxLibsPlugin(),
    UnoCSS({ ...unoConfig, configFile: false }),
    {
      name: 'drop-ort-wasm',
      generateBundle(_, bundle) {
        for (const key of Object.keys(bundle)) {
          if (key.includes('ort-wasm') && key.endsWith('.wasm')) {
            delete bundle[key]
          }
        }
      },
    },
    vue({
      script: { propsDestructure: true, defineModel: true },
      include: [/\.vue$/, /\.md$/],
      template: {
        compilerOptions: {
          isCustomElement: (tag) => {
            return tag.includes(':') || tag.startsWith('yt-') || tag.startsWith('cap-')
          },
        },
      },
    }),
    vueJsx(),
    svgLoader({
      svgoConfig: {
        plugins: [
          {
            name: 'preset-default',
            params: {
              overrides: {
                removeEditorsNSData: false,
              },
            },
          },
          removeSodipodiInkscape,
          'convertStyleToAttrs',
          'removeUselessDefs',
          'removeUselessStrokeAndFill',
          'removeUnusedNS',
          'removeEmptyText',
          'removeEmptyContainers',
          'cleanupIds',
        ],
      },
    }),
    Markdown({
      wrapperClasses: (id) => (id.includes('/content/docs/') || id.includes('\\content\\docs\\') ? 'docs-prose' : 'markdown-body'),
      markdownSetup: setupDocsMarkdown,
    }),
    Components({
      dirs: ['src/apps/docs/components/mdx'],
      resolvers: [],
      dts: 'src/components.d.ts',
      extensions: ['vue', 'md'],
      include: [/\.vue$/, /\.vue\?vue/, /\.md$/],
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5100,
    watch: {
      // 避免 chokidar 在 Windows 为大量自动生成模型与外部软链打开重复目录句柄
      ignored: ['**/VTsuru/**', '**/dist/**', '**/src/api/generated/model/**'],
    },
  },
  resolve: {
    alias: {
      '@': import.meta.dirname + '/src',
      '@vtsuru/danmaku': import.meta.dirname + '/packages/danmaku/src/index.ts',
    },
  },
  define: {
    'process.env': {},
    // 用 globalThis 而非 window：主线程/Web Worker/Node 均存在，避免 worker 内 window 未定义报错
    global: 'globalThis',
    __BUILD_TIME__: JSON.stringify(buildVersion.builtAt),
  },
  optimizeDeps: {
    include: ['vue', 'vue-router'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: ['chrome90', 'edge90', 'firefox90', 'safari15'],
    manifest: true,
    // 生产环境建议关闭以减少产物体积与网络请求
    sourcemap: false,
    minify: 'oxc',
    // 当前存在 Monaco 与部分按页面懒加载的大块产物，保留告警会持续产生已知噪音。
    chunkSizeWarningLimit: 4000,
    rolldownOptions: {
      onLog(level, log, defaultHandler) {
        const logId = log.id ?? log.loc?.file ?? ''
        if (level === 'warn' && log.code === 'EVAL' && logId.includes('@protobufjs/inquire/index.js')) {
          return
        }
        defaultHandler(level, log)
      },
      output: {
        codeSplitting: {
          groups: [
            {
              // 基础运行时 helper 单独归组，避免被 echarts 等重型依赖吸纳导致非图表页反向引入
              name: 'runtime-vendor',
              test: /(?:[\\/]node_modules[\\/](@babel[\\/]runtime|tslib|@swc[\\/]helpers)[\\/]|^\0@oxc-project\+runtime@[^/]+\/helpers\/)/,
              priority: -3,
            },
            {
              // 优先级高于 sfc-compiler-vendor，防止编译器组递归吸纳 @vue/shared 导致首屏反向依赖编译器
              name: 'vue-vendor',
              test: /[\\/]node_modules[\\/](vue[\\/](dist|index)|@vue[\\/](runtime-core|runtime-dom|reactivity|shared)|vue-router|pinia)[\\/]/,
              priority: -4,
            },
            {
              // 自定义 HTML CSS 校验/重写与源码编译共享依赖，优先级高于编译器组以避免拉取 compiler-sfc
              name: 'css-tree-vendor',
              test: /[\\/]node_modules[\\/](css-tree|mdn-data|source-map-js)[\\/]/,
              priority: -5,
            },
            {
              // 自定义 HTML 编译专用依赖，严禁混入 vue-vendor 污染常规页面首屏
              name: 'sfc-compiler-vendor',
              test: /[\\/]node_modules[\\/](@vue[\\/]compiler-\w+|vue[\\/]compiler-sfc|sucrase|@babel[\\/]parser|estree-walker)[\\/]/,
              priority: -6,
            },
            {
              // Keep picker-only icons out of the shared UI chunk.
              name: 'user-page-icon-catalog',
              test: /\?nav-icon$/,
              includeDependenciesRecursively: false,
              priority: -9,
            },
            {
              name: 'ui-vendor',
              test: /(?:[\\/]node_modules[\\/](@vueuse[\\/](core|router)|reka-ui|lucide-vue-next|vue-sonner|class-variance-authority|clsx|tailwind-merge|date-fns|mitt|idb-keyval|motion-v)[\\/]|[\\/]src[\\/]shared[\\/](ui[\\/](accordion|alert|alert-dialog|avatar|badge|button|card|checkbox|dialog|dropdown-menu|empty|form-field|input|label|number-field|popover|progress|radio-group|select|separator|setting-row|sheet|skeleton|spin|switch|tabs|tag|textarea|toggle-group|tooltip)[\\/]|utils[\\/]cn\.ts|config[\\/]theme[\\/]scope\.ts))/,
              priority: -10,
            },
            // 精细化切分大体积依赖，提升缓存与首屏体积可控性
            {
              name: 'echarts-vendor',
              test: /[\\/]node_modules[\\/](echarts|zrender|vue-echarts)[\\/]/,
              priority: -20,
            },
            {
              name: 'tiptap-vendor',
              test: /[\\/]node_modules[\\/](@tiptap|prosemirror-\w+)[\\/]/,
              priority: -20,
            },
            {
              name: 'hyperdx-vendor',
              test: /[\\/]node_modules[\\/]@hyperdx[\\/]/,
              priority: -20,
            },
            {
              // 避开 sentry/fingerprint 关键字，防止广告拦截器或隐私插件误杀错误监控分包
              name: 'telemetry-vendor',
              test: /(?:[\\/]node_modules[\\/](@sentry|@fingerprintjs)[\\/]|[\\/]src[\\/]shared[\\/]services[\\/]sentry\.ts$)/,
              priority: -20,
            },
            {
              name: 'xlsx-vendor',
              test: /[\\/]node_modules[\\/]xlsx[\\/]/,
              priority: -20,
            },
            {
              name: 'jszip-vendor',
              test: /[\\/]node_modules[\\/]jszip[\\/]/,
              priority: -20,
            },
            {
              name: 'snapdom-vendor',
              test: /[\\/]node_modules[\\/]@zumer[\\/]snapdom[\\/]/,
              priority: -20,
            },
            {
              name: 'three-vendor',
              test: /[\\/]node_modules[\\/]three[\\/]/,
              priority: -20,
            },
            {
              name: 'user-page-core',
              test: /[\\/]src[\\/]domains[\\/]user-page[\\/](?:(?:background|canvasColor|featureMeta|theme|themeColor|themeConfig)\.ts$|block[\\/](?:customHtmlContract|definitions|embed|pageLayout|propertyCapabilities|qrcode|schema|schemaTypes|socialPlatforms|themeValidation|validationUtils)\.ts$|runtime[\\/]observability\.ts$)/,
              priority: -25,
              includeDependenciesRecursively: false,
            },
            {
              name: 'user-page-rendering',
              test: /[\\/]src[\\/]domains[\\/]user-page[\\/](?:(?:featureNavigation|pageTitle)\.ts$|block[\\/](?:customHtmlRuntime|customHtmlValidation|emptyBlock|richTextImages|sectionNavigation|visibility)\.ts$|runtime[\\/](?:draftPreview|query)\.ts$)/,
              priority: -25,
              includeDependenciesRecursively: false,
            },
            {
              name: 'user-page-editor',
              test: /[\\/]src[\\/]apps[\\/]manage[\\/]pages[\\/]user-page-builder[\\/](?:(?:constants|editorHelpers|previewThemeContext|userPageBlockTree|userPageImageUpload)\.ts$|components[\\/](?:editors[\\/]PropsGrid\.vue|block-props-editors[\\/]useBlockPropsEditor\.ts$))/,
              priority: -25,
              includeDependenciesRecursively: false,
            },
            {
              name: 'user-page-editor-api',
              test: /[\\/]src[\\/]api[\\/]generated[\\/](?:check-in|file|forum|live-request|point|song-list|user|user-pages|video-collect)[\\/]/,
              entriesAware: true,
              entriesAwareMergeThreshold: 48 * 1024,
              priority: -25,
              includeDependenciesRecursively: false,
            },
            {
              // 合并纯枚举/常量生成模型，消除几十个几百字节的微型 chunk（全站复用、gzip 仅数 KiB）
              name: 'api-models',
              test: /[\\/]src[\\/]api[\\/]generated[\\/]model[\\/]/,
              priority: -28,
              includeDependenciesRecursively: false,
            },
            {
              // 聚合首屏基础运行时（不含 entry.ts 所需的 platform / staleChunkReload，避免入口反向膨胀）
              name: 'app-runtime',
              test: /[\\/]src[\\/](?:api[\\/](?:account|auth|client-types|orval-mutator|query)\.ts$|app[\\/](?:mitt\.ts$|router[\\/]|store[\\/])|assets[\\/]svgs[\\/](?:netease|fivesing)\.svg|shared[\\/](?:config[\\/]|motion[\\/]|storage[\\/]|utils[\\/]|polyfills\.ts$|components[\\/]BrandLoader\.vue|rpc[\\/]desktopBridge\.ts$|services[\\/](?:analytics|frontendUpdate)\.ts$)|domains[\\/]live-reserve[\\/]biliReserveApi\.ts$)/,
              priority: -30,
              includeDependenciesRecursively: false,
            },
            {
              // 聚合管理台壳层独占依赖（侧栏/顶栏/鉴权门/播放器/弹幕抓取；不含公共登录框 RegisterAndLogin，避免串入公开页与编辑器）
              name: 'manage-shell',
              test: /[\\/]src[\\/](?:apps[\\/]manage[\\/](?:components[\\/](?:layout|event-fetcher)[\\/]|styles[\\/]manage-page\.css$)|domains[\\/]music[\\/])/,
              priority: -32,
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
})
