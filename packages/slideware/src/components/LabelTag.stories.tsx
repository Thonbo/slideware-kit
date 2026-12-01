import type { Meta, StoryObj } from '@storybook/react-vite'
import { LabelTag } from './LabelTag'

/**
 * **LabelTag** — accent-colored pill label for annotating slides.
 *
 * Two sizes — both bold uppercase Montserrat on an accent background.
 *
 * | Variant | Font size | Token | Background | Radius |
 * |---------|-----------|-------|------------|--------|
 * | Big | 28px | `--text-label` | accent-700 | 14px |
 * | Small | 20px | `--text-label-sm` | accent-800 | `--radius-xl` (pill) |
 *
 * Figma text styles: **Label** (big), **Label sm** (small).
 */
const meta: Meta<typeof LabelTag> = {
  title: 'Components/LabelTag',
  component: LabelTag,
  tags: ['autodocs'],
  argTypes: {
    size: {
      control: 'radio',
      options: ['big', 'small'],
      description: 'Size variant — big for slide annotations, small for compact tags',
      table: { defaultValue: { summary: 'big' } },
    },
    children: {
      control: 'text',
      description: 'Tag text content',
    },
  },
  decorators: [
    (Story) => (
      <div style={{ padding: 40, background: '#e8e8e8' }}>
        <Story />
      </div>
    ),
  ],
}

export default meta
type Story = StoryObj<typeof LabelTag>

/** Default big variant — uppercase bold label at 28px on accent-700 background. */
export const Big: Story = {
  args: {
    children: 'Claude Code',
    size: 'big',
  },
}

/** Small pill variant — uppercase bold at 20px on darker accent-800 background. */
export const Small: Story = {
  args: {
    children: 'Claude Code',
    size: 'small',
  },
}
