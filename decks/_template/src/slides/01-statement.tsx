import { SlideItem } from '@components/SlideItem'
import { Logo } from '@components/Logo'

/** Pattern: STATEMENT — label, 140px headline, one remember-line. One idea per slide. */
export default function StatementSlide() {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', width: '100%', height: '100%', padding: 120 }}>
      <SlideItem
        label="Section label"
        heading={'One idea,\nstated plainly.'}
        statementLabel="Remember"
        statementText="The line the room should leave with"
      />
      <Logo />
    </div>
  )
}
