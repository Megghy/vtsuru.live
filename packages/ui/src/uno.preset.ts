import { definePreset, presetWind4 } from 'unocss'

export const presetVtsuru = definePreset(() => ({
  name: 'vtsuru',
  presets: [presetWind4()],
  shortcuts: {
    'flex-center': 'flex items-center justify-center',
    'flex-between': 'flex items-center justify-between',
    'scrollbar-thin': '[scrollbar-width:thin]',
  },
  theme: {
    colors: {
      background: 'var(--background)',
      foreground: 'var(--foreground)',
      card: 'var(--card)',
      'card-foreground': 'var(--card-foreground)',
      muted: 'var(--muted)',
      'muted-foreground': 'var(--muted-foreground)',
      border: 'var(--border)',
      primary: 'var(--primary)',
      'primary-foreground': 'var(--primary-foreground)',
    },
  },
}))
