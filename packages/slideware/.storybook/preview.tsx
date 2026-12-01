import type { Preview } from '@storybook/react-vite'
import '../src/styles/fonts.css'
import '../src/styles/tokens.css'
import '../src/styles/base.css'
import '../src/styles/tailwind.css'

const THEMES = ['default', 'dark-orange', 'modernist']

const preview: Preview = {
  tags: ['autodocs'],
  globalTypes: {
    theme: { description: 'Deck theme', toolbar: { icon: 'paintbrush', items: THEMES, dynamicTitle: true } },
  },
  initialGlobals: { theme: 'default' },
  decorators: [
    (Story, ctx) => {
      document.documentElement.className = `theme-${ctx.globals.theme}`
      // Foundation and UI stories render at their own size; slide components on a scaled 1920x1080 card.
      if (ctx.parameters.card === false) return <div style={{ padding: 24, background: 'var(--color-surface)', width: '100%', boxSizing: 'border-box' }}><Story /></div>
      // Slides are designed at 1920x1080; show components on a scaled card.
      return (
        <div style={{ width: 1920, height: 1080, transform: 'scale(0.5)', transformOrigin: '0 0', background: 'var(--card-background)', position: 'relative', padding: 120 }}>
          <Story />
        </div>
      )
    },
  ],
}
export default preview
