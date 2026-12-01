import type { Meta, StoryObj } from '@storybook/react-vite'
import { SlideItem } from './SlideItem'

const meta = {
  title: 'Slides/SlideItem',
  component: SlideItem,
  parameters: {
    layout: 'centered',
    backgrounds: { default: 'slide', values: [{ name: 'slide', value: '#f8f8f7' }] },
  },
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div style={{
        width: 1440,
        height: 840,
        display: 'flex',
        alignItems: 'center',
        padding: '120px 240px',
        overflow: 'hidden',
      }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SlideItem>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    ghostNumber: 1,
    label: 'Blank Canvas',
    heading: 'Prompt the vision / style',
    statementLabel: 'WHY',
    statementText: 'Quickstart: "The System", start small',
  },
}
