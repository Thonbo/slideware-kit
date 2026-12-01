import type { Meta, StoryObj } from '@storybook/react-vite'
import { Ghost } from './Ghost'

const meta = {
  title: 'Slides/Ghost',
  component: Ghost,
  parameters: {
    layout: 'centered',
    backgrounds: { default: 'slide', values: [{ name: 'slide', value: '#f8f8f7' }] },
  },
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div style={{ position: 'relative', width: 960, height: 800, overflow: 'hidden' }}>
        <div style={{ position: 'relative', left: 500, top: 400 }}>
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof Ghost>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { number: 1 } }
