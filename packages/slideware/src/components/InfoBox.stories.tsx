import type { Meta, StoryObj } from '@storybook/react-vite'
import { InfoBox } from './InfoBox'

const meta: Meta<typeof InfoBox> = {
  title: 'Components/Info Box',
  component: InfoBox,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 1000, padding: 40 }}>
        <Story />
      </div>
    ),
  ],
}

export default meta
type Story = StoryObj<typeof InfoBox>

export const Default: Story = {
  args: {
    number: '01',
    children: (
      <>
        LLM's need a lot of structure and description
        <br />
        That takes a lot of time and effort
      </>
    ),
  },
}
