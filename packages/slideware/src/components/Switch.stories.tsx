import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Switch } from './Switch'

const meta = {
  title: 'UI/Switch',
  component: Switch,
  parameters: { card: false,
    layout: 'centered',
    backgrounds: { default: 'dark', values: [{ name: 'dark', value: '#0a0a0a' }] },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Switch>

export default meta
type Story = StoryObj<typeof meta>

export const On: Story = { args: { label: 'Theme', checked: true, onChange: () => {} } }
export const Off: Story = { args: { label: 'Safe mode', checked: false, onChange: () => {} } }

export const Interactive: Story = {
  args: { label: 'Theme', checked: false, onChange: () => {} },
  render: () => {
    const [theme, setTheme] = useState(false)
    const [safe, setSafe] = useState(false)
    return (
      <div style={{ display: 'flex', gap: 24 }}>
        <Switch label="Theme" checked={theme} onChange={setTheme} />
        <Switch label="Safe" checked={safe} onChange={setSafe} />
      </div>
    )
  },
}
