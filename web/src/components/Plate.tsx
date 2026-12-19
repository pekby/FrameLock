// Plakayı Türk plakası biçiminde, seri numarasını etiket olarak gösterir.
import { normalizeAsset } from '../lib/muhur'

export function formatPlate(label: string): { text: string; isPlate: boolean } {
  const n = normalizeAsset(label)
  const m = n.match(/^(\d{2})([A-Z]{1,3})(\d{2,4})$/)
  return m ? { text: `${m[1]} ${m[2]} ${m[3]}`, isPlate: true } : { text: n, isPlate: false }
}

export default function Plate({ label, size = 'md' }: { label: string; size?: 'md' | 'lg' }) {
  const { text, isPlate } = formatPlate(label)
  if (!text) return null
  return isPlate ? (
    <span className={`plate${size === 'lg' ? ' plate-lg' : ''}`} aria-label={`Plaka ${text}`}>
      <span className="plate-tr" aria-hidden="true">
        TR
      </span>
      <span className="plate-text">{text}</span>
    </span>
  ) : (
    <span className={`plate serial${size === 'lg' ? ' plate-lg' : ''}`} aria-label={`Seri no ${text}`}>
      <span className="plate-text">{text}</span>
    </span>
  )
}
