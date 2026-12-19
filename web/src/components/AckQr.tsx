// Karşı taraf onay linki için QR kodu.
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { Hex } from 'viem'

export function ackLink(sid: Hex, assetQuery: string) {
  return `${location.origin}${location.pathname}#/onay/${sid}${assetQuery ? `?${assetQuery}` : ''}`
}

export default function AckQr({ sid, assetQuery, size = 220 }: { sid: Hex; assetQuery: string; size?: number }) {
  const link = ackLink(sid, assetQuery)
  const [svg, setSvg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0d0b17', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(null))
  }, [link])

  return (
    <div className="ack-qr">
      {svg && <div className="qr" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />}
      <button
        className="btn small ghost"
        onClick={async () => {
          await navigator.clipboard.writeText(link)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
      >
        {copied ? 'Kopyalandı' : 'Onay linkini kopyala'}
      </button>
    </div>
  )
}
