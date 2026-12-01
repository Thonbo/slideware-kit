import { useEffect, useState } from 'react'
import { themes } from '@presentation/theme-registry'

/** The id of the theme currently on <html> (class `theme-<id>`). Updates live when "Next Theme" is pressed. */
function read(): string {
  const cls = Array.from(document.documentElement.classList).find(c => c.startsWith('theme-'))
  return cls ? cls.slice(6) : 'default'
}

export function useTheme() {
  const [id, setId] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setId(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => mo.disconnect()
  }, [])
  return { id, label: themes.find(t => t.id === id)?.label ?? id }
}
