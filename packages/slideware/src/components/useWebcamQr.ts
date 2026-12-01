import { useEffect, useRef, useState } from 'react'

export type WebcamState = 'starting' | 'on' | 'denied' | 'unsupported'

interface Detector { detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>> }
declare global {
  interface Window { BarcodeDetector?: new (opts: { formats: string[] }) => Detector }
}

/**
 * The laptop's webcam, reading QR codes held up to it (the phone's direct-link
 * answer). Chrome's built-in BarcodeDetector does the reading — no library.
 *
 * Starts when `active` turns on and stops the camera the moment it goes off,
 * after the first matching code, or on unmount. `onReady` fires once the camera
 * is running (or has been refused): with camera permission, Chrome hands WebRTC
 * real local addresses, so the direct-link offer is made after this.
 */
export function useWebcamQr(active: boolean, accept: (v: string) => boolean, onCode: (v: string) => void, onReady: () => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [state, setState] = useState<WebcamState>('starting')
  const cb = useRef({ accept, onCode, onReady })
  cb.current = { accept, onCode, onReady }

  useEffect(() => {
    if (!active) return
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    const stop = () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach(t => t.stop())
      stream = null
    }
    const Barcode = window.BarcodeDetector
    if (!Barcode || !navigator.mediaDevices?.getUserMedia) {
      setState('unsupported')
      cb.current.onReady()
      return
    }
    const detector = new Barcode({ formats: ['qr_code'] })
    setState('starting')
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then(async s => {
        if (stopped) return s.getTracks().forEach(t => t.stop())
        stream = s
        const video = videoRef.current
        if (video) {
          video.srcObject = s
          await video.play().catch(() => {})
        }
        setState('on')
        cb.current.onReady()
        const scan = async () => {
          if (stopped) return
          const v = videoRef.current
          if (v && v.readyState >= 2) {
            try {
              for (const code of await detector.detect(v)) {
                if (cb.current.accept(code.rawValue)) {
                  cb.current.onCode(code.rawValue)
                  return stop()
                }
              }
            } catch { /* a frame the detector could not read */ }
          }
          timer = window.setTimeout(scan, 150)
        }
        void scan()
      })
      .catch(() => {
        if (stopped) return
        setState('denied')
        cb.current.onReady()
      })
    return stop
  }, [active])

  return { videoRef, state }
}
