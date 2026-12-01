import type { Meta, StoryObj } from '@storybook/react-vite'
import { InfoBox } from './InfoBox'

const meta: Meta<typeof InfoBox> = {
  title: 'Components/InfoBox',
  component: InfoBox,
  args: { number: '01', children: 'A numbered callout.' },
  decorators: [Story => <div style={{ width: 760 }}><Story /></div>],
}
export default meta
export const Single: StoryObj<typeof InfoBox> = {}
export const List: StoryObj<typeof InfoBox> = {
  render: () => (
    <div style={{ width: 760, display: 'grid', gap: 24 }}>
      <InfoBox number="01">Export the comp as JSON.</InfoBox>
      <InfoBox number="02">Convert it with one command.</InfoBox>
      <InfoBox number="03">Play it as a build step.</InfoBox>
    </div>
  ),
}
