import { useEffect, useMemo, useState } from 'react'
import qrcode from 'qrcode-generator'
import { formatPairCode, pairLink, pairingConfigured } from '@engine/pair-room'
import { loopPairSound, type PairSoundMode } from '@engine/pair-sound'

type SoundSetting = PairSoundMode | 'off'
// v2: the default moved from Silent (near-ultrasound) to Audible on 27 Nov 2026 —
// the ultrasonic chirp hurt some people's ears. A new key drops old saved choices.
const SOUND_KEY = 'slideware:pair-sound-v2'
const readSound = (): SoundSetting => {
  try {
    const v = localStorage.getItem(SOUND_KEY)
    return v === 'silent' || v === 'off' ? v : 'audible'
  } catch {
    return 'audible'
  }
}

interface PairOverlayProps {
  code: string
  status: 'off' | 'connecting' | 'joined'
  phone: boolean
  onClose: () => void
  onNewCode: () => void
}

/**
 * PairOverlay — "pair your phone" card, shown over the stage (Q or the phone
 * button). Scanning the QR opens the Speaker app straight into the pairing;
 * the code is there to type when a camera is not handy. Closes itself a beat
 * after the phone says hello, so the room sees it for as short as possible.
 */
export function PairOverlay({ code, status, phone, onClose, onNewCode }: PairOverlayProps) {
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(pairLink(code))
    qr.make()
    return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true })
  }, [code])

  useEffect(() => {
    if (!phone) return
    const t = window.setTimeout(onClose, 1800)
    return () => window.clearTimeout(t)
  }, [phone, onClose])

  // The chirp loops while the card is open and no phone has connected — the
  // Speaker app listens from launch, so it pairs on its own. Remembered per viewer.
  const [sound, setSound] = useState<SoundSetting>(readSound)
  const chooseSound = (s: SoundSetting) => {
    setSound(s)
    try { localStorage.setItem(SOUND_KEY, s) } catch { /* private mode */ }
  }
  const broadcasting = pairingConfigured && sound !== 'off' && !phone
  useEffect(() => {
    if (!broadcasting) return
    return loopPairSound(code, sound as PairSoundMode)
  }, [broadcasting, code, sound])

  // No backend configured: say nothing technical on stage (the console explains setup).
  const line = phone ? 'Phone connected' : !pairingConfigured || status === 'joined' ? 'Waiting for your phone…' : 'Connecting…'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pair your phone"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(8, 8, 10, 0.72)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        animation: 'pair-in 260ms cubic-bezier(.16,1,.3,1)',
      }}
    >
      <style>{`
        @keyframes pair-in { from { opacity: 0 } }
        @keyframes pair-pulse { 50% { opacity: .35 } }
        .pair-qr svg { width: 100%; height: 100%; display: block }
        .pair-qr svg rect[fill="#ffffff"], .pair-qr svg path[fill="#ffffff"] { fill: #fff }
      `}</style>
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(440px, calc(100vw - 32px))',
          padding: 32,
          borderRadius: 28,
          background: '#141416',
          color: '#efebe5',
          border: '1px solid rgba(255,255,255,.1)',
          boxShadow: '0 40px 120px -20px rgba(0,0,0,.7)',
          fontFamily: 'var(--font-sans, system-ui)',
          textAlign: 'center',
        }}
      >
        <div style={{ font: '500 12px/1 var(--font-mono, monospace)', letterSpacing: '.18em', textTransform: 'uppercase', color: '#9a948c' }}>
          Pair your phone
        </div>
        <div
          className="pair-qr"
          aria-hidden="true"
          style={{ width: 232, height: 232, margin: '24px auto 20px', padding: 10, borderRadius: 16, background: '#fff' }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <div
          aria-label={`Pairing code ${code.split('').join(' ')}`}
          style={{ font: '600 48px/1 var(--font-mono, ui-monospace, monospace)', letterSpacing: '.12em', color: '#fff' }}
        >
          {formatPairCode(code)}
        </div>
        <p style={{ margin: '18px 0 0', fontSize: 15, lineHeight: 1.5, color: '#9a948c' }}>
          Open <strong style={{ color: '#efebe5', fontWeight: 500 }}>Slideware Speaker</strong> near the laptop and it pairs by sound,
          or scan the QR, or type the code. Works on any network.
        </p>
        <div
          aria-live="polite"
          style={{
            marginTop: 20,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '9px 14px',
            borderRadius: 999,
            fontSize: 14,
            background: phone ? 'rgba(34,197,94,.14)' : 'rgba(255,255,255,.06)',
            color: phone ? '#4ade80' : '#c9c3bb',
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: phone ? '#22c55e' : status === 'joined' ? '#a78bfa' : '#f59e0b',
              animation: phone ? undefined : 'pair-pulse 1.4s ease-in-out infinite',
            }}
          />
          {line}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 24 }}>
          <span style={{ fontSize: 13, color: '#9a948c', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden="true" style={{ display: 'inline-block', width: 14, textAlign: 'center',
              animation: broadcasting ? 'pair-pulse 1.5s ease-in-out infinite' : undefined, opacity: broadcasting ? 1 : 0.4 }}>♪</span>
            Sound
          </span>
          <div role="radiogroup" aria-label="Pairing sound" style={{ display: 'inline-flex', padding: 3, borderRadius: 999, background: 'rgba(255,255,255,.06)' }}>
            {([['audible', 'Audible', 'An audible chirp every few seconds — most reliable, and comfortable for everyone'],
               ['silent', 'Ultrasonic', 'Near-ultrasound: most adults can\'t hear it, but some people (often younger) hear a piercing whine. Laptop speakers, phone close.'],
               ['off', 'Off', 'No sound — pair by QR or code']] as const).map(([value, label, tip]) => (
              <button key={value} type="button" role="radio" aria-checked={sound === value} title={tip}
                onClick={() => chooseSound(value)}
                style={{
                  border: 'none', borderRadius: 999, padding: '8px 14px', cursor: 'pointer',
                  font: '500 13px/1 var(--font-sans, system-ui)',
                  background: sound === value ? '#efebe5' : 'transparent',
                  color: sound === value ? '#0b0b0c' : '#c9c3bb',
                }}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 10 }}>
          <button type="button" onClick={onNewCode} style={btn(false)}>New code</button>
          <button type="button" onClick={onClose} style={btn(true)}>Done</button>
        </div>
      </div>
    </div>
  )
}

const btn = (primary: boolean): React.CSSProperties => ({
  border: primary ? 'none' : '1px solid rgba(255,255,255,.16)',
  background: primary ? '#efebe5' : 'transparent',
  color: primary ? '#0b0b0c' : '#efebe5',
  borderRadius: 999,
  padding: '11px 20px',
  font: '500 14px/1 var(--font-sans, system-ui)',
  cursor: 'pointer',
})
