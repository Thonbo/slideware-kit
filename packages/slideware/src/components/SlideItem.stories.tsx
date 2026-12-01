import type { Meta, StoryObj } from '@storybook/react-vite'
import { SlideItem } from './SlideItem'

const meta: Meta<typeof SlideItem> = {
  title: 'Components/SlideItem',
  component: SlideItem,
  args: { label: 'Section label', heading: 'One idea,\nstated plainly.', statementLabel: 'Remember', statementText: 'The line the room should leave with' },
}
export default meta
export const Default: StoryObj<typeof SlideItem> = {}
export const WithGhostNumber: StoryObj<typeof SlideItem> = { args: { ghostNumber: 3 } }
export const NoStatementLabel: StoryObj<typeof SlideItem> = { args: { statementLabel: undefined } }
