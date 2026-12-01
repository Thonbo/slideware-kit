import type { Meta, StoryObj } from '@storybook/react-vite'
import { Statement } from './Statement'

const meta = {
  title: 'Slides/Statement',
  component: Statement,
  parameters: {
    layout: 'padded',
    backgrounds: { default: 'slide', values: [{ name: 'slide', value: '#f8f8f7' }] },
  },
  tags: ['autodocs'],
  argTypes: {
    text: { control: 'text' },
  },
} satisfies Meta<typeof Statement>

export default meta
type Story = StoryObj<typeof meta>

/** Label baseline-aligned with single-line body text. */
export const Default: Story = {
  args: {
    label: 'BY',
    text: 'Philip Illum Thonbo',
  },
}

/** Label baseline stays on the first line when body wraps to two lines. */
export const MultiLine: Story = {
  args: {
    label: 'WHY',
    text: 'FASTER TOKENS, STYLES,\nSCREENS, COMPONENTS',
  },
}

/** Label-less variant for standalone body statements. */
export const WithoutLabel: Story = {
  args: {
    text: 'Priorities | Data | Design | Architecture',
  },
}
