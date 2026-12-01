import type { Meta, StoryObj } from '@storybook/react-vite'
import { Header } from './Header'

const meta = {
  title: 'Slides/Header',
  component: Header,
  parameters: {
    layout: 'padded',
    backgrounds: { default: 'slide', values: [{ name: 'slide', value: '#f8f8f7' }] },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Header>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    label: 'Blank Canvas',
    heading: 'Prompt the vision / style',
  },
}
