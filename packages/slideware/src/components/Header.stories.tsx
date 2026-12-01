import type { Meta, StoryObj } from '@storybook/react-vite'
import { Header } from './Header'

const meta: Meta<typeof Header> = {
  title: 'Components/Header',
  component: Header,
  args: { label: 'Section label', heading: 'One idea,\nstated plainly.', size: 'heading' },
  argTypes: { size: { control: 'inline-radio', options: ['heading', 'subheading'] } },
}
export default meta
export const Heading: StoryObj<typeof Header> = {}
export const Subheading: StoryObj<typeof Header> = { args: { size: 'subheading', heading: 'A headline over a diagram' } }
