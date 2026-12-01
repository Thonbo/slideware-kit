import type { Meta, StoryObj } from '@storybook/react-vite'
import { SlideIcon } from './SlideIcon'

const meta: Meta<typeof SlideIcon> = {
  title: 'Components/SlideIcon',
  component: SlideIcon,
  args: { icon: 'telescope' },
  argTypes: {
    icon: { control: 'select', options: ['cable', 'forklift', 'telescope', 'expand', 'layers', 'brain', 'refresh-cw', 'triangle', 'shield-check', 'palette', 'code-xml', 'hammer', 'brain-circuit', 'eye'] },
  },
  parameters: { docs: { description: { component: 'A ghosted icon in the bottom-right corner of the slide.' } } },
}
export default meta
export const Ghost: StoryObj<typeof SlideIcon> = {}
