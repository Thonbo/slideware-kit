import type { Meta, StoryObj } from '@storybook/react-vite'
import { SlideController } from './SlideController'

const meta = {
  title: 'UI/SlideController',
  component: SlideController,
  parameters: { card: false,
    layout: 'centered',
    backgrounds: { default: 'dark', values: [{ name: 'dark', value: '#0a0a0a' }] },
  },
  tags: ['autodocs'],
  argTypes: {
    activeIndex: { control: { type: 'number', min: 0 } },
    totalSlides: { control: { type: 'number', min: 1 } },
    onFirst: { table: { type: { summary: '() => void' }, category: 'Navigation' } },
    onPrev: { table: { type: { summary: '() => void' }, category: 'Navigation' } },
    onNext: { table: { type: { summary: '() => void' }, category: 'Navigation' } },
    onLast: { table: { type: { summary: '() => void' }, category: 'Navigation' } },
    onThemeToggle: { table: { type: { summary: '() => void' }, category: 'Appearance' } },
    onFullscreen: { table: { type: { summary: '() => void' }, category: 'Appearance' } },
    isFullscreen: { table: { category: 'Appearance' } },
  },
} satisfies Meta<typeof SlideController>

export default meta
type Story = StoryObj<typeof meta>

const noop = () => {}

export const Default: Story = {
  args: {
    activeIndex: 2,
    totalSlides: 7,
    onFirst: noop,
    onPrev: noop,
    onNext: noop,
    onLast: noop,
    onThemeToggle: noop,
    onFullscreen: noop,
    isFullscreen: false,
  },
}

export const FirstSlide: Story = {
  args: {
    ...Default.args,
    activeIndex: 0,
  },
}

export const LastSlide: Story = {
  args: {
    ...Default.args,
    activeIndex: 6,
  },
}
