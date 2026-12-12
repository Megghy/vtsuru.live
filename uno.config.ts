import { defineConfig, presetWind3, type Preset } from 'unocss'

// presetWind3 内置 breakpoints 变体会先截走 max-[...]/min-[...]，
// 因此通过前置 preset 抢先匹配 Tailwind v4 风格任意宽容器查询变体。
const containerQueryArbitraryPreset: Preset = {
  name: 'vtsuru-container-query-arbitrary',
  variants: [
    {
      name: 'container-query-arbitrary',
      match(matcher) {
        const match = matcher.match(/^@(?:(max|min)-\[([^\]]+)\]|\[(max|min)-width:([^\]]+)\]):/)
        if (!match) return
        const bound = (match[1] || match[3]) as 'max' | 'min'
        const rawValue = (match[2] || match[4]).trim()
        if (!/^\d+(?:\.\d+)?(?:px|rem|em|cqi|cqw)$/.test(rawValue)) return
        const num = Number.parseFloat(rawValue)
        const pxScaled = Math.round((rawValue.endsWith('rem') || rawValue.endsWith('em') ? num * 16 : num) * 10)
        // max-width 按断点降序（640px -> 380px），min-width 按断点升序，保证窄/宽断点正确层叠覆盖
        const parentOrder = bound === 'max' ? 1_000_000 - pxScaled : pxScaled
        return {
          matcher: matcher.slice(match[0].length),
          handle: (input, next) =>
            next({
              ...input,
              parent: `${input.parent ? `${input.parent} $$ ` : ''}@container (${bound}-width: ${rawValue})`,
              parentOrder,
            }),
        }
      },
    },
  ],
}

// tailwindcss-animate keyframes + duration variable bridge
const animatePreflightCSS = `
@keyframes enter {
  from {
    opacity: var(--tw-enter-opacity, 1);
    transform: translate3d(var(--tw-enter-translate-x, 0), var(--tw-enter-translate-y, 0), 0)
      scale3d(var(--tw-enter-scale, 1), var(--tw-enter-scale, 1), var(--tw-enter-scale, 1))
      rotate(var(--tw-enter-rotate, 0));
  }
}
@keyframes exit {
  to {
    opacity: var(--tw-exit-opacity, 1);
    transform: translate3d(var(--tw-exit-translate-x, 0), var(--tw-exit-translate-y, 0), 0)
      scale3d(var(--tw-exit-scale, 1), var(--tw-exit-scale, 1), var(--tw-exit-scale, 1))
      rotate(var(--tw-exit-rotate, 0));
  }
}
@keyframes accordion-down {
  from { height: 0; }
  to   { height: var(--reka-accordion-content-height); }
}
@keyframes accordion-up {
  from { height: var(--reka-accordion-content-height); }
  to   { height: 0; }
}
@keyframes spin {
  to { transform: rotate(360deg); }
}
@keyframes dialog-enter {
  from {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
}
@keyframes dialog-exit {
  from {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
  to {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.95);
  }
}
@keyframes overlay-enter {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes overlay-exit {
  from { opacity: 1; }
  to { opacity: 0; }
}
/* duration-* also sets --tw-animation-duration so animate-in/out respect it */
.duration-75  { --tw-animation-duration: 75ms;   }
.duration-100 { --tw-animation-duration: 100ms;  }
.duration-150 { --tw-animation-duration: 150ms;  }
.duration-200 { --tw-animation-duration: 200ms;  }
.duration-300 { --tw-animation-duration: 300ms;  }
.duration-500 { --tw-animation-duration: 500ms;  }
.duration-700 { --tw-animation-duration: 700ms;  }
.duration-1000{ --tw-animation-duration: 1000ms; }
`

export default defineConfig({
  presets: [containerQueryArbitraryPreset, presetWind3()],
  preflights: [
    { getCSS: () => animatePreflightCSS },
    {
      getCSS: () =>
        `
*, ::before, ::after {
  --un-default-border-color: var(--border);
  border-color: var(--border);
}
.no-scrollbar::-webkit-scrollbar, .scrollbar-none::-webkit-scrollbar {
  display: none;
}
.no-scrollbar, .scrollbar-none {
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.scrollbar-thin {
  scrollbar-width: thin;
  scrollbar-color: var(--border) transparent;
}
.scrollbar-thin::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.scrollbar-thin::-webkit-scrollbar-thumb {
  background-color: var(--border);
  border-radius: 9999px;
}
`.trim(),
    },
  ],
  content: {
    pipeline: {
      include: [/\.(vue|svelte|[jt]sx|mdx?|astro|elm|php|phtml|html)($|\?)/, 'src/**/*.{ts,js}'],
    },
  },
  safelist: [
    'text-primary',
    'text-primary-foreground',
    'text-secondary',
    'text-secondary-foreground',
    'text-muted',
    'text-muted-foreground',
    'text-destructive',
    'text-destructive-foreground',
    'text-accent',
    'text-accent-foreground',
    'text-brand',
    'text-brand-foreground',
    'bg-primary',
    'bg-secondary',
    'bg-muted',
    'bg-destructive',
    'bg-accent',
    'bg-brand',
    'bg-control',
    'bg-inset',
    'h-control-xs',
    'h-control-sm',
    'h-control-default',
    'h-control-lg',
    'min-h-control-xs',
    'min-h-control-sm',
    'min-h-control-default',
    'min-h-control-lg',
    'size-control-xs',
    'size-control-sm',
    'size-control-default',
    'size-control-lg',
  ],
  blocklist: [
    // 防止 LRC 歌词时间戳（如 [00:00.00]、[mm:ss.xx]）被 UnoCSS 误解析为非法 CSS 任意属性导致 lightningcss 压缩失败
    /^\[\d+:/,
    /^\[mm:ss/,
  ],
  rules: [
    ['h-control-xs', { height: 'var(--control-h-xs, 28px)' }],
    ['h-control-sm', { height: 'var(--control-h-sm, 32px)' }],
    ['h-control-default', { height: 'var(--control-h-default, 36px)' }],
    ['h-control-lg', { height: 'var(--control-h-lg, 40px)' }],
    ['min-h-control-xs', { 'min-height': 'var(--control-h-xs, 28px)' }],
    ['min-h-control-sm', { 'min-height': 'var(--control-h-sm, 32px)' }],
    ['min-h-control-default', { 'min-height': 'var(--control-h-default, 36px)' }],
    ['min-h-control-lg', { 'min-height': 'var(--control-h-lg, 40px)' }],
    ['size-control-xs', { width: 'var(--control-h-xs, 28px)', height: 'var(--control-h-xs, 28px)' }],
    ['size-control-sm', { width: 'var(--control-h-sm, 32px)', height: 'var(--control-h-sm, 32px)' }],
    ['size-control-default', { width: 'var(--control-h-default, 36px)', height: 'var(--control-h-default, 36px)' }],
    ['size-control-lg', { width: 'var(--control-h-lg, 40px)', height: 'var(--control-h-lg, 40px)' }],
    // ── Safe Area 辅助规则 (OBS 浏览器源 / 移动端 / 客户端视口) ─────────
    ['pt-safe', { 'padding-top': 'env(safe-area-inset-top, 0px)' }],
    ['pb-safe', { 'padding-bottom': 'env(safe-area-inset-bottom, 0px)' }],
    ['pl-safe', { 'padding-left': 'env(safe-area-inset-left, 0px)' }],
    ['pr-safe', { 'padding-right': 'env(safe-area-inset-right, 0px)' }],
    // ── animate-in / animate-out core ──────────────────────────────────────
    [
      'animate-in',
      {
        'animation-name': 'enter',
        'animation-duration': 'var(--tw-animation-duration, 150ms)',
        'animation-fill-mode': 'both',
        '--tw-enter-opacity': 'initial',
        '--tw-enter-scale': 'initial',
        '--tw-enter-rotate': 'initial',
        '--tw-enter-translate-x': 'initial',
        '--tw-enter-translate-y': 'initial',
      },
    ],
    [
      'animate-out',
      {
        'animation-name': 'exit',
        'animation-duration': 'var(--tw-animation-duration, 150ms)',
        'animation-fill-mode': 'both',
        '--tw-exit-opacity': 'initial',
        '--tw-exit-scale': 'initial',
        '--tw-exit-rotate': 'initial',
        '--tw-exit-translate-x': 'initial',
        '--tw-exit-translate-y': 'initial',
      },
    ],

    // ── Accordion ──────────────────────────────────────────────────────────
    ['animate-accordion-down', { animation: 'accordion-down 0.2s ease-out' }],
    ['animate-accordion-up', { animation: 'accordion-up 0.2s ease-out' }],

    // ── Spin (standard rotation animation) ───────────────────────────────────
    ['animate-spin', { animation: 'spin 1s linear infinite' }],

    // ── Dialog & Overlay (centered zoom/fade) ──────────────────────────────
    ['animate-dialog-in', { animation: 'dialog-enter 180ms cubic-bezier(0.16, 1, 0.3, 1) forwards' }],
    ['animate-dialog-out', { animation: 'dialog-exit 140ms ease-in forwards' }],
    ['animate-overlay-in', { animation: 'overlay-enter 180ms cubic-bezier(0.16, 1, 0.3, 1) forwards' }],
    ['animate-overlay-out', { animation: 'overlay-exit 140ms ease-in forwards' }],

    // ── Fade modifiers ─────────────────────────────────────────────────────
    [/^fade-in-(\d+)$/, ([, n]) => ({ '--tw-enter-opacity': `${Number(n) / 100}` })],
    [/^fade-out-(\d+)$/, ([, n]) => ({ '--tw-exit-opacity': `${Number(n) / 100}` })],

    // ── Zoom modifiers ─────────────────────────────────────────────────────
    [/^zoom-in-(\d+)$/, ([, n]) => ({ '--tw-enter-scale': `${Number(n) / 100}` })],
    [/^zoom-out-(\d+)$/, ([, n]) => ({ '--tw-exit-scale': `${Number(n) / 100}` })],

    // ── Slide in from (full 100%) ──────────────────────────────────────────
    ['slide-in-from-top', { '--tw-enter-translate-y': '-100%' }],
    ['slide-in-from-bottom', { '--tw-enter-translate-y': '100%' }],
    ['slide-in-from-left', { '--tw-enter-translate-x': '-100%' }],
    ['slide-in-from-right', { '--tw-enter-translate-x': '100%' }],

    // ── Slide in from (spacing scale n × 0.25rem) ─────────────────────────
    [/^slide-in-from-top-(\d+)$/, ([, n]) => ({ '--tw-enter-translate-y': `-${Number(n) * 0.25}rem` })],
    [/^slide-in-from-bottom-(\d+)$/, ([, n]) => ({ '--tw-enter-translate-y': `${Number(n) * 0.25}rem` })],
    [/^slide-in-from-left-(\d+)$/, ([, n]) => ({ '--tw-enter-translate-x': `-${Number(n) * 0.25}rem` })],
    [/^slide-in-from-right-(\d+)$/, ([, n]) => ({ '--tw-enter-translate-x': `${Number(n) * 0.25}rem` })],

    // ── Slide in from (fraction n/d → percentage) ─────────────────────────
    [
      /^slide-in-from-top-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-enter-translate-y': `-${((+n / +d) * 100).toFixed(4)}%` }),
    ],
    [
      /^slide-in-from-bottom-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-enter-translate-y': `${((+n / +d) * 100).toFixed(4)}%` }),
    ],
    [
      /^slide-in-from-left-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-enter-translate-x': `-${((+n / +d) * 100).toFixed(4)}%` }),
    ],
    [
      /^slide-in-from-right-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-enter-translate-x': `${((+n / +d) * 100).toFixed(4)}%` }),
    ],

    // ── Slide in from (arbitrary value [v]) ───────────────────────────────
    [/^slide-in-from-top-\[(.+)\]$/, ([, v]) => ({ '--tw-enter-translate-y': `-${v}` })],
    [/^slide-in-from-bottom-\[(.+)\]$/, ([, v]) => ({ '--tw-enter-translate-y': v })],
    [/^slide-in-from-left-\[(.+)\]$/, ([, v]) => ({ '--tw-enter-translate-x': `-${v}` })],
    [/^slide-in-from-right-\[(.+)\]$/, ([, v]) => ({ '--tw-enter-translate-x': v })],

    // ── Slide out to (full 100%) ───────────────────────────────────────────
    ['slide-out-to-top', { '--tw-exit-translate-y': '-100%' }],
    ['slide-out-to-bottom', { '--tw-exit-translate-y': '100%' }],
    ['slide-out-to-left', { '--tw-exit-translate-x': '-100%' }],
    ['slide-out-to-right', { '--tw-exit-translate-x': '100%' }],

    // ── Slide out to (spacing scale) ──────────────────────────────────────
    [/^slide-out-to-top-(\d+)$/, ([, n]) => ({ '--tw-exit-translate-y': `-${Number(n) * 0.25}rem` })],
    [/^slide-out-to-bottom-(\d+)$/, ([, n]) => ({ '--tw-exit-translate-y': `${Number(n) * 0.25}rem` })],
    [/^slide-out-to-left-(\d+)$/, ([, n]) => ({ '--tw-exit-translate-x': `-${Number(n) * 0.25}rem` })],
    [/^slide-out-to-right-(\d+)$/, ([, n]) => ({ '--tw-exit-translate-x': `${Number(n) * 0.25}rem` })],

    // ── Slide out to (fraction) ────────────────────────────────────────────
    [
      /^slide-out-to-top-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-exit-translate-y': `-${((+n / +d) * 100).toFixed(4)}%` }),
    ],
    [
      /^slide-out-to-bottom-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-exit-translate-y': `${((+n / +d) * 100).toFixed(4)}%` }),
    ],
    [
      /^slide-out-to-left-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-exit-translate-x': `-${((+n / +d) * 100).toFixed(4)}%` }),
    ],
    [
      /^slide-out-to-right-(\d+)\/(\d+)$/,
      ([, n, d]) => ({ '--tw-exit-translate-x': `${((+n / +d) * 100).toFixed(4)}%` }),
    ],

    // ── Slide out to (arbitrary value) ────────────────────────────────────
    [/^slide-out-to-top-\[(.+)\]$/, ([, v]) => ({ '--tw-exit-translate-y': `-${v}` })],
    [/^slide-out-to-bottom-\[(.+)\]$/, ([, v]) => ({ '--tw-exit-translate-y': v })],
    [/^slide-out-to-left-\[(.+)\]$/, ([, v]) => ({ '--tw-exit-translate-x': `-${v}` })],
    [/^slide-out-to-right-\[(.+)\]$/, ([, v]) => ({ '--tw-exit-translate-x': v })],

    // duration-* also needs to set --tw-animation-duration for data-variant usage
    // (e.g. data-[state=closed]:duration-300 on Sheet)
    [/^duration-(\d+)$/, ([, n]) => ({ '--tw-animation-duration': `${n}ms` })],
  ],
  theme: {
    colors: {
      border: 'color-mix(in srgb, var(--border) calc(<alpha-value> * 100%), transparent)',
      input: 'color-mix(in srgb, var(--input) calc(<alpha-value> * 100%), transparent)',
      ring: 'color-mix(in srgb, var(--ring) calc(<alpha-value> * 100%), transparent)',
      background: 'color-mix(in srgb, var(--background) calc(<alpha-value> * 100%), transparent)',
      foreground: 'color-mix(in srgb, var(--foreground) calc(<alpha-value> * 100%), transparent)',
      primary: 'color-mix(in srgb, var(--primary) calc(<alpha-value> * 100%), transparent)',
      'primary-foreground': 'color-mix(in srgb, var(--primary-foreground) calc(<alpha-value> * 100%), transparent)',
      secondary: 'color-mix(in srgb, var(--secondary) calc(<alpha-value> * 100%), transparent)',
      'secondary-foreground': 'color-mix(in srgb, var(--secondary-foreground) calc(<alpha-value> * 100%), transparent)',
      destructive: 'color-mix(in srgb, var(--destructive) calc(<alpha-value> * 100%), transparent)',
      'destructive-foreground':
        'color-mix(in srgb, var(--destructive-foreground) calc(<alpha-value> * 100%), transparent)',
      muted: 'color-mix(in srgb, var(--muted) calc(<alpha-value> * 100%), transparent)',
      'muted-foreground': 'color-mix(in srgb, var(--muted-foreground) calc(<alpha-value> * 100%), transparent)',
      accent: 'color-mix(in srgb, var(--accent) calc(<alpha-value> * 100%), transparent)',
      'accent-foreground': 'color-mix(in srgb, var(--accent-foreground) calc(<alpha-value> * 100%), transparent)',
      popover: 'color-mix(in srgb, var(--popover) calc(<alpha-value> * 100%), transparent)',
      'popover-foreground': 'color-mix(in srgb, var(--popover-foreground) calc(<alpha-value> * 100%), transparent)',
      card: 'color-mix(in srgb, var(--card) calc(<alpha-value> * 100%), transparent)',
      'card-foreground': 'color-mix(in srgb, var(--card-foreground) calc(<alpha-value> * 100%), transparent)',
      control: 'color-mix(in srgb, var(--control) calc(<alpha-value> * 100%), transparent)',
      inset: 'color-mix(in srgb, var(--inset) calc(<alpha-value> * 100%), transparent)',
      brand: 'color-mix(in srgb, var(--brand) calc(<alpha-value> * 100%), transparent)',
      'brand-foreground': 'color-mix(in srgb, var(--brand-foreground) calc(<alpha-value> * 100%), transparent)',
      'brand-soft': 'color-mix(in srgb, var(--brand-soft) calc(<alpha-value> * 100%), transparent)',
      'brand-tint': 'color-mix(in srgb, var(--brand-tint) calc(<alpha-value> * 100%), transparent)',
    },
    borderRadius: {
      lg: 'var(--radius)',
      inner: 'var(--radius-inner, var(--radius-control))',
      md: 'var(--radius-control)',
      sm: 'var(--radius-small)',
    },
  },
  shortcuts: [
    // 超高频 Flex 居中对齐快捷类 (消除全站 150+ 处长串模板代码)
    ['flex-center', 'flex items-center justify-center'],
    ['inline-flex-center', 'inline-flex items-center justify-center'],
    ['flex-between', 'flex items-center justify-between'],
    ['flex-col-center', 'flex flex-col items-center justify-center'],
    // 常用微交互与紧凑型管理台快捷类
    ['btn-interactive', 'transition-all duration-150 active:scale-[0.98] select-none'],
    ['card-interactive', 'transition-all duration-150 hover:border-foreground/25 hover:shadow-sm'],
    ['list-item-interactive', 'transition-colors duration-120 hover:bg-muted/50 cursor-pointer'],
    ['panel-surface', 'bg-card border border-border rounded-lg shadow-sm'],
  ],
})
