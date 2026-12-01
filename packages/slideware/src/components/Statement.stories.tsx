import type { Meta, StoryObj } from '@storybook/react-vite'
import { Statement } from './Statement'

const meta: Meta<typeof Statement> = {
  title: 'Components/Statement',
  component: Statement,
  args: { label: 'Remember', text: 'The line the room should leave with.' },
  decorators: [Story => <div style={{ width: 1100 }}><Story /></div>],
}
export default meta
export const WithLabel: StoryObj<typeof Statement> = {}
export const NoLabel: StoryObj<typeof Statement> = { args: { label: undefined } }
