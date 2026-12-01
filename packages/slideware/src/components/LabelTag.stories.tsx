import type { Meta, StoryObj } from '@storybook/react-vite'
import { LabelTag } from './LabelTag'

const meta: Meta<typeof LabelTag> = {
  title: 'Components/LabelTag',
  component: LabelTag,
  args: { children: 'Now: default', size: 'big' },
  // Slides use the big size only: the small one is 20 px, under the 28 px floor (rules/layout-and-type.md).
  argTypes: { size: { control: false } },
}
export default meta
export const Big: StoryObj<typeof LabelTag> = {}
