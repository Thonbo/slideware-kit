import { Header } from '@components/Header'
import { LabelTag } from '@components/LabelTag'
import { InfoBox } from '@components/InfoBox'
import { Statement } from '@components/Statement'
import { Logo } from '@components/Logo'

/**
 * Pattern: COMPONENT VOCABULARY — the package parts every slide is built from.
 * Header (label + rule + heading), LabelTag, InfoBox, Statement. Import them from
 * @components/*; never re-draw them inside a slide.
 */
export default function ComponentsSlide() {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: 120, gap: 56 }}>
      <Header label="Header" heading="Label, rule, headline" size="subheading" />
      <div style={{ flex: 1, display: 'flex', gap: 96, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 40, alignItems: 'flex-start', width: 640 }}>
          <LabelTag>LabelTag</LabelTag>
          <Statement label="Statement" text={'A line a headline\ncan lean on.'} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, width: 880 }}>
          <InfoBox number="01">InfoBox: a numbered callout.</InfoBox>
          <InfoBox number="02">Import it, never redraw it.</InfoBox>
        </div>
      </div>
      <Logo />
    </div>
  )
}
