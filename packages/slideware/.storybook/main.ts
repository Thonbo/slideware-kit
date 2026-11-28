import type { StorybookConfig } from '@storybook/react-vite'
import { mergeConfig } from 'vite'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { slidewareConfig } from '../vite'

// Stories resolve deck aliases (@deck/brand, @slides/cover…) against the template deck.
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx|mdx)'],
  framework: { name: '@storybook/react-vite', options: {} },
  viteFinal: async base => {
    const { plugins, resolve: r } = slidewareConfig(resolve(dirname(fileURLToPath(import.meta.url)), '../../../decks/_template'))
    return mergeConfig(base, { plugins: plugins?.filter((p: any) => p && p.name !== 'vite:react-babel'), resolve: r })
  },
}
export default config
