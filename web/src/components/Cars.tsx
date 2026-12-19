// Araç çizimleri: kuşbakışı (otopark, kroki) ve yandan (yolda giden arabalar). Düz, geometrik.
import { useEffect, useState } from 'react'

export const CAR_COLORS = {
  coral: '#ff6b5b',
  teal: '#19b9a0',
  sun: '#ffc93c',
  sky: '#4da3ff',
  white: '#f4f2ff',
  plum: '#9b7bff',
} as const

const GLASS = '#cfe3ff'
const TIRE = '#16122e'

/** Kullanıcı hareketi azaltmayı seçtiyse animasyonları çizme. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

interface TopProps {
  color: string
  /** Aracın merkezi */
  x: number
  y: number
  /** Derece; 0 = burnu yukarı */
  rotate?: number
  scale?: number
  /** Sağ ön kapıda çizik */
  scratch?: boolean
}

/** Kuşbakışı araç. Yerel koordinatlar: 60 x 110, merkez (30, 55). */
export function CarTop({ color, x, y, rotate = 0, scale = 1, scratch }: TopProps) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale}) translate(-30 -55)`}>
      <rect x="1" y="17" width="9" height="19" rx="3" fill={TIRE} />
      <rect x="50" y="17" width="9" height="19" rx="3" fill={TIRE} />
      <rect x="1" y="73" width="9" height="19" rx="3" fill={TIRE} />
      <rect x="50" y="73" width="9" height="19" rx="3" fill={TIRE} />
      <rect x="5" y="3" width="50" height="104" rx="17" fill={color} />
      <ellipse cx="4" cy="39" rx="3.5" ry="2.5" fill={color} />
      <ellipse cx="56" cy="39" rx="3.5" ry="2.5" fill={color} />
      <rect x="11" y="5" width="9" height="4" rx="2" fill="#fff6c8" />
      <rect x="40" y="5" width="9" height="4" rx="2" fill="#fff6c8" />
      <path d="M13 33 H47 L43 46 H17 Z" fill={GLASS} />
      <rect x="16" y="46" width="28" height="30" rx="4" fill="#000" fillOpacity="0.12" />
      <path d="M17 76 H43 L46 86 H14 Z" fill={GLASS} />
      <rect x="11" y="101" width="9" height="3.5" rx="1.5" fill="#ff3b4e" />
      <rect x="40" y="101" width="9" height="3.5" rx="1.5" fill="#ff3b4e" />
      {scratch && <path d="M51 52 l2 3 l-3 2 l3 3 l-2 3" fill="none" stroke="#16122e" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  )
}

/** Yandan araç (burnu sağa). viewBox 0 0 84 38. */
export function CarSide({ color, className }: { color: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 84 38" aria-hidden="true">
      <path d="M4 27 Q4 21 11 20 L23 19 L31 10 Q33 8 37 8 L55 8 Q59 8 62 11 L70 19 L76 20 Q80 21 80 26 L80 29 Q80 31 78 31 L6 31 Q4 31 4 29 Z" fill={color} />
      <path d="M33 11 L44 11 L44 19 L27 19 Z" fill={GLASS} />
      <path d="M47 11 L56 11 Q58 11 60 13 L65 19 L47 19 Z" fill={GLASS} />
      <rect x="74" y="22" width="5" height="3" rx="1.5" fill="#fff3b0" />
      <rect x="4.5" y="22" width="3" height="3" rx="1" fill="#ff3b4e" />
      <circle cx="21" cy="31" r="6.5" fill={TIRE} />
      <circle cx="21" cy="31" r="2.6" fill="#d9d4f0" />
      <circle cx="63" cy="31" r="6.5" fill={TIRE} />
      <circle cx="63" cy="31" r="2.6" fill="#d9d4f0" />
    </svg>
  )
}

/** Telefon simgesi, (0,0) merkezli. */
function Phone({ blink }: { blink: boolean }) {
  return (
    <g>
      <rect x="-9" y="-14" width="18" height="28" rx="4" fill="#16122e" stroke="#fff" strokeWidth="1.5" />
      <rect x="-6.5" y="-10" width="13" height="19" rx="1.5" fill="#836ef9" />
      <circle cx="0" cy="-0.5" r="3" fill="#ff3b4e">
        {blink && <animate attributeName="opacity" values="1;0.2;1" dur="1s" repeatCount="indefinite" />}
      </circle>
    </g>
  )
}

const ORBIT = 'M345 190 A85 58 0 0 1 260 248 A85 58 0 0 1 175 190 A85 58 0 0 1 260 132 A85 58 0 0 1 345 190 Z'
const LOOP = 8 // saniye
/** Mühür noktaları: ön, sağ yan, arka, sol yan (araç sağa bakıyor). */
const STAMPS = [
  { x: 322, y: 190, t: 0.02 },
  { x: 268, y: 228, t: 0.25 },
  { x: 198, y: 190, t: 0.5 },
  { x: 252, y: 152, t: 0.75 },
]

/** Ana sayfa sahnesi: kuşbakışı otopark; ortadaki aracın etrafında telefon dönüyor, mühürler sırayla basılıyor. */
export function ParkingScene() {
  const reduced = useReducedMotion()
  const bays = [40, 130, 220, 310, 400, 490]
  return (
    <svg className="parking-scene" viewBox="0 0 530 380" role="img" aria-label="Otoparkta bir aracın etrafında dönerek çekim yapan telefon; her yan mühürleniyor">
      {/* park yerleri */}
      {bays.map((x) => (
        <g key={x}>
          <rect x={x - 2} y="0" width="4" height="118" rx="2" fill="#ffd23f" />
          <rect x={x - 2} y="262" width="4" height="118" rx="2" fill="#ffd23f" />
        </g>
      ))}
      <rect x="0" y="188" width="530" height="4" fill="none" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <rect key={i} x={10 + i * 54} y="188" width="26" height="4" rx="2" fill="#ffffff" fillOpacity="0.35" />
      ))}

      {/* park etmiş araçlar */}
      <CarTop color={CAR_COLORS.sky} x={85} y={60} rotate={180} />
      <CarTop color={CAR_COLORS.white} x={265} y={60} rotate={180} />
      <CarTop color={CAR_COLORS.sun} x={445} y={60} rotate={180} />
      <CarTop color={CAR_COLORS.teal} x={85} y={320} />
      <CarTop color={CAR_COLORS.plum} x={355} y={320} />

      {/* teslim alınan araç */}
      <ellipse cx="260" cy="190" rx="85" ry="58" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 6" />
      <CarTop color={CAR_COLORS.coral} x={260} y={190} rotate={90} scratch />

      {/* çizik vurgusu: telefon sağ yandan geçerken */}
      <g>
        <circle cx="255" cy="211" r="9" fill="none" stroke="#ffd23f" strokeWidth="2.5" opacity={reduced ? 1 : 0}>
          {!reduced && <animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.25;0.28;0.95;1" dur={`${LOOP}s`} repeatCount="indefinite" />}
        </circle>
        <g opacity={reduced ? 1 : 0}>
          {!reduced && <animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.27;0.3;0.95;1" dur={`${LOOP}s`} repeatCount="indefinite" />}
          <rect x="196" y="256" width="118" height="24" rx="12" fill="#ffd23f" />
          <text x="255" y="272" textAnchor="middle" className="scene-label">
            Çizik, 7. saniyede
          </text>
        </g>
      </g>

      {/* mühürler */}
      {STAMPS.map((s) => (
        <g key={s.t} opacity={reduced ? 1 : 0}>
          {!reduced && (
            <animate attributeName="opacity" values="0;0;1;1;0" keyTimes={`0;${s.t};${(s.t + 0.02).toFixed(2)};0.95;1`} dur={`${LOOP}s`} repeatCount="indefinite" />
          )}
          <circle cx={s.x} cy={s.y} r="10" fill="#2e2373" stroke="#b9abff" strokeWidth="2.5" />
          <circle cx={s.x} cy={s.y} r="6.5" fill="none" stroke="#b9abff" strokeWidth="1" />
          <path d={`M${s.x - 3.5} ${s.y} l2.5 2.5 l4.5 -5`} fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}

      {/* telefon */}
      {reduced ? (
        <g transform="translate(345 190)">
          <Phone blink={false} />
        </g>
      ) : (
        <g>
          <animateMotion dur={`${LOOP}s`} repeatCount="indefinite" path={ORBIT} />
          <Phone blink />
        </g>
      )}
    </svg>
  )
}

/** Sayfa genişliğinde yol şeridi; küçük arabalar yavaşça geçer. */
export function RoadStrip() {
  return (
    <div className="road" aria-hidden="true">
      <div className="road-line" />
      <CarSide color={CAR_COLORS.coral} className="road-car c1" />
      <CarSide color={CAR_COLORS.teal} className="road-car c2" />
      <CarSide color={CAR_COLORS.sun} className="road-car c3" />
    </div>
  )
}
