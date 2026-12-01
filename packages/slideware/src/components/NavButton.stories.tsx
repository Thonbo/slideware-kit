import type { Meta, StoryObj } from '@storybook/react-vite'
import { NavButton } from './NavButton'

const meta = {
  title: 'UI/NavButton',
  component: NavButton,
  parameters: { card: false,
    layout: 'centered',
    backgrounds: { default: 'dark', values: [{ name: 'dark', value: '#0a0a0a' }] },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NavButton>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { icon: 'chevron-right', onClick: () => {}, title: 'Next' } }
export const Disabled: Story = { args: { icon: 'chevron-left', onClick: () => {}, disabled: true, title: 'Disabled' } }
