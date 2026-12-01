import { SlideItem } from '@components/SlideItem'
import { Logo } from '@components/Logo'

/** Pattern: CLOSING — same anatomy as the statement slide, with the one next action. */
export default function ClosingSlide() {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', width: '100%', height: '100%', padding: 120 }}>
      <SlideItem
        label="Closing"
        heading={'Clone it.\nMake it yours.'}
        statementLabel="Run"
        statementText={'npm run new -- my-talk "Title" default'}
      />
      <Logo />
    </div>
  )
}
