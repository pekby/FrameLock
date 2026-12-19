// Araç çizimleri: kuşbakışı (otopark, kroki) ve yandan (yolda giden arabalar).
// Resimli, sıcak palet: gölgeli kaporta, koyu camlar, köşelerde yapraklar.
import { useEffect, useState } from 'react'

export const CAR_COLORS = {
  coral: '#e8633f',
  teal: '#4fae7a',
  sun: '#f2b93b',
  sky: '#5b8fd9',
  white: '#f3ead6',
  plum: '#9a7fd6',
} as const

const GLASS = '#2a2c4e'
const GLASS_HI = '#4b5d8a'
const TIRE = '#1d1a33'

/** Hex rengi koyulaştırır (amt < 0) ya da açar (amt > 0). */
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt))
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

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
  x: number
  y: number
  /** Derece; 0 = burnu yukarı */
  rotate?: number
  scale?: number
  /** Sağ ön kapıda çizik */
  scratch?: boolean
  shadow?: boolean
}

/** Kuşbakışı araç. Yerel koordinatlar: 60 x 110, merkez (30, 55). */
export function CarTop({ color, x, y, rotate = 0, scale = 1, scratch, shadow = true }: TopProps) {
  const dark = shade(color, -0.28)
  const light = shade(color, 0.18)
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale}) translate(-30 -55)`}>
      {shadow && <rect x="8" y="8" width="50" height="104" rx="18" fill="#000" opacity="0.22" />}
      <rect x="1.5" y="18" width="8" height="18" rx="3" fill={TIRE} />
      <rect x="50.5" y="18" width="8" height="18" rx="3" fill={TIRE} />
      <rect x="1.5" y="74" width="8" height="18" rx="3" fill={TIRE} />
      <rect x="50.5" y="74" width="8" height="18" rx="3" fill={TIRE} />
      <rect x="5" y="3" width="50" height="104" rx="18" fill={color} stroke={dark} strokeWidth="1.4" />
      <path d="M14 12 Q30 7 46 12" fill="none" stroke={dark} strokeOpacity="0.45" strokeWidth="1.2" />
      <path d="M22 16 V28 M38 16 V28" stroke={dark} strokeOpacity="0.3" strokeWidth="1" />
      <ellipse cx="3.5" cy="40" rx="3.5" ry="2.6" fill={color} stroke={dark} strokeWidth="1" />
      <ellipse cx="56.5" cy="40" rx="3.5" ry="2.6" fill={color} stroke={dark} strokeWidth="1" />
      <rect x="10" y="5.5" width="10" height="4.5" rx="2" fill="#fff4c4" />
      <rect x="40" y="5.5" width="10" height="4.5" rx="2" fill="#fff4c4" />
      <path d="M12 33 Q30 27 48 33 L44 47 Q30 44 16 47 Z" fill={GLASS} />
      <path d="M17 34 Q26 31 33 31 L30 36 Q23 36 18 38 Z" fill={GLASS_HI} opacity="0.8" />
      <rect x="11" y="48" width="3.5" height="27" rx="1.5" fill={GLASS} />
      <rect x="45.5" y="48" width="3.5" height="27" rx="1.5" fill={GLASS} />
      <rect x="16" y="47" width="28" height="29" rx="5" fill={light} />
      <path d="M16 77 Q30 80 44 77 L47 88 Q30 93 13 88 Z" fill={GLASS} />
      <rect x="10" y="100" width="10" height="4" rx="1.8" fill="#ff5a4e" />
      <rect x="40" y="100" width="10" height="4" rx="1.8" fill="#ff5a4e" />
      {scratch && <path d="M51 52 l2.5 3 l-3.5 2 l3.5 3 l-2.5 3" fill="none" stroke="#1d1a33" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  )
}

/** Yandan araç (burnu sağa). viewBox 0 0 84 38. */
export function CarSide({ color, className }: { color: string; className?: string }) {
  const dark = shade(color, -0.28)
  return (
    <svg className={className} viewBox="0 0 84 38" aria-hidden="true">
      <path d="M4 27 Q4 21 11 20 L23 19 L31 10 Q33 8 37 8 L55 8 Q59 8 62 11 L70 19 L76 20 Q80 21 80 26 L80 29 Q80 31 78 31 L6 31 Q4 31 4 29 Z" fill={color} stroke={dark} strokeWidth="1.2" />
      <path d="M33 11 L44 11 L44 19 L27 19 Z" fill={GLASS} />
      <path d="M47 11 L56 11 Q58 11 60 13 L65 19 L47 19 Z" fill={GLASS} />
      <rect x="74" y="22" width="5" height="3" rx="1.5" fill="#fff4c4" />
      <rect x="4.5" y="22" width="3" height="3" rx="1" fill="#ff5a4e" />
      <circle cx="21" cy="31" r="6.5" fill={TIRE} />
      <circle cx="21" cy="31" r="2.6" fill="#d9d4f0" />
      <circle cx="63" cy="31" r="6.5" fill={TIRE} />
      <circle cx="63" cy="31" r="2.6" fill="#d9d4f0" />
    </svg>
  )
}

const LEAF = 'M0 0 C6 -7 6 -17 0 -26 C-6 -17 -6 -7 0 0 Z'
const LEAF_COLORS = ['#7d8f3a', '#a3a845', '#5f8a4c', '#e08a3c', '#c9653a', '#d9a441']

/** Köşe yaprakları: dönüşleri ve renkleri sabit, rastgele değil (her çizimde aynı). */
function Foliage({ x, y, rotate, scale = 1 }: { x: number; y: number; rotate: number; scale?: number }) {
  const leaves = [
    [-50, 0, 0],
    [-25, 4, 1],
    [0, 0, 2],
    [25, 3, 3],
    [50, 1, 4],
    [-38, 18, 5],
    [12, 16, 0],
    [38, 20, 3],
  ]
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      {leaves.map(([a, d, c], i) => (
        <g key={i} transform={`rotate(${a}) translate(0 ${-d})`}>
          <path d={LEAF} fill={LEAF_COLORS[c]} />
          <path d="M0 -2 V-22" stroke="#000" strokeOpacity="0.18" strokeWidth="1" />
        </g>
      ))}
    </g>
  )
}

function Sparkle({ x, y, r, color, delay, reduced }: { x: number; y: number; r: number; color: string; delay: number; reduced: boolean }) {
  return (
    <path
      d={`M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z`}
      fill={color}
    >
      {!reduced && <animate attributeName="opacity" values="1;0.35;1" dur="2.4s" begin={`${delay}s`} repeatCount="indefinite" />}
    </path>
  )
}

/** Resimli telefon: şeftali gövde, vizörlü ekran. (0,0) merkezli. */
function Phone({ blink }: { blink: boolean }) {
  return (
    <g transform="rotate(-14)">
      <rect x="-12" y="-19" width="24" height="38" rx="6" fill="#ef8f6e" stroke="#b3583f" strokeWidth="1.2" />
      <rect x="-9" y="-14" width="18" height="27" rx="2.5" fill="#c8ece3" />
      <path d="M-6 -9 v-2.5 h2.5 M3.5 -11.5 h2.5 v2.5 M6 5 v2.5 h-2.5 M-3.5 7.5 h-2.5 v-2.5" fill="none" stroke="#2a2c4e" strokeWidth="1.2" />
      <circle cx="0" cy="-1.5" r="3.2" fill="none" stroke="#2a2c4e" strokeWidth="1.2" />
      <circle cx="0" cy="-1.5" r="1.2" fill="#e8633f">{blink && <animate attributeName="opacity" values="1;0.2;1" dur="1s" repeatCount="indefinite" />}</circle>
      <circle cx="0" cy="16" r="1.4" fill="#b3583f" />
    </g>
  )
}

const ORBIT = 'M345 190 A85 58 0 0 1 260 248 A85 58 0 0 1 175 190 A85 58 0 0 1 260 132 A85 58 0 0 1 345 190 Z'
const LOOP = 8 // saniye
/** Mühür noktaları: ön, sağ yan, arka, sol yan (araç sağa bakıyor). */
const STAMPS = [
  { x: 326, y: 190, t: 0.02 },
  { x: 272, y: 230, t: 0.25 },
  { x: 194, y: 190, t: 0.5 },
  { x: 248, y: 150, t: 0.75 },
]
const MINT = '#9ad9b8'
const GOLD = '#e8b23a'

/** Ana sayfa sahnesi: kuşbakışı otopark; ortadaki aracın etrafında telefon dönüyor, her yan sırayla mühürleniyor. */
export function ParkingScene() {
  const reduced = useReducedMotion()
  const bays = [40, 130, 220, 310, 400, 490]
  const fade = (start: number) =>
    reduced ? null : <animate attributeName="opacity" values="0;0;1;1;0" keyTimes={`0;${start};${(start + 0.03).toFixed(2)};0.95;1`} dur={`${LOOP}s`} repeatCount="indefinite" />
  return (
    <svg className="parking-scene" viewBox="0 0 530 380" role="img" aria-label="Otoparkta bir aracın etrafında dönerek çekim yapan telefon; her yan mühürleniyor, çizik 7. saniyede işaretleniyor">
      <defs>
        <clipPath id="lot-clip">
          <rect width="530" height="380" rx="24" />
        </clipPath>
        <filter id="grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.09 0" />
        </filter>
      </defs>
      <g clipPath="url(#lot-clip)">
        <rect width="530" height="380" fill="#4a4475" />
        <rect width="530" height="380" filter="url(#grain)" />

        {bays.map((x) => (
          <g key={x}>
            <rect x={x - 2.5} y="0" width="5" height="118" rx="2.5" fill={GOLD} />
            <rect x={x - 2.5} y="262" width="5" height="118" rx="2.5" fill={GOLD} />
          </g>
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <rect key={i} x={8 + i * 54} y="187.5" width="28" height="5" rx="2.5" fill={GOLD} opacity="0.85" />
        ))}

        <CarTop color={CAR_COLORS.sky} x={85} y={60} rotate={180} />
        <CarTop color={CAR_COLORS.white} x={265} y={60} rotate={180} />
        <CarTop color={CAR_COLORS.sun} x={445} y={60} rotate={180} />
        <CarTop color={CAR_COLORS.teal} x={85} y={322} />
        <CarTop color={CAR_COLORS.plum} x={445} y={322} />

        <Foliage x={-8} y={44} rotate={115} scale={1.5} />
        <Foliage x={538} y={48} rotate={-115} scale={1.5} />
        <Foliage x={-6} y={350} rotate={65} scale={1.6} />
        <Foliage x={536} y={348} rotate={-65} scale={1.6} />
        <Foliage x={300} y={396} rotate={0} scale={1.1} />

        {/* yörünge: üst-sol altın, alt-sağ turkuaz */}
        <path d="M175 190 A85 58 0 0 1 345 190" fill="none" stroke={GOLD} strokeWidth="2" strokeDasharray="6 7" strokeLinecap="round" />
        <path d="M345 190 A85 58 0 0 1 175 190" fill="none" stroke={MINT} strokeWidth="2" strokeDasharray="6 7" strokeLinecap="round" />
        <path d="M318 147 l7 -1 l-2 7" fill="none" stroke={MINT} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M204 233 l-7 1 l2 -7" fill="none" stroke={GOLD} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <Sparkle x={210} y={150} r={6} color="#fbf1dc" delay={0} reduced={reduced} />
        <Sparkle x={278} y={128} r={7} color={GOLD} delay={0.6} reduced={reduced} />
        <Sparkle x={172} y={203} r={6} color={GOLD} delay={1.2} reduced={reduced} />
        <Sparkle x={333} y={226} r={6} color={MINT} delay={1.8} reduced={reduced} />

        <CarTop color={CAR_COLORS.coral} x={260} y={190} rotate={90} scratch />

        {/* çizik vurgusu */}
        <circle cx="256" cy="214" r="9.5" fill="none" stroke={GOLD} strokeWidth="2.5" opacity={reduced ? 1 : 0}>
          {fade(0.25)}
        </circle>

        {/* mühürler */}
        {STAMPS.map((s) => (
          <g key={s.t} opacity={reduced ? 1 : 0}>
            {fade(s.t)}
            <circle cx={s.x} cy={s.y} r="11" fill="#3b3566" stroke={MINT} strokeWidth="2.5" />
            <path d={`M${s.x - 4} ${s.y} l3 3 l5 -6`} fill="none" stroke={MINT} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}

        {/* etiket: çizik saniyesi + Monad mühürlü */}
        <g opacity={reduced ? 1 : 0}>
          {fade(0.27)}
          <path d="M256 238 l9 13 h-18 Z" fill="#fbf1dc" />
          <rect x="186" y="250" width="140" height="54" rx="10" fill="#fbf1dc" />
          <text x="256" y="271" textAnchor="middle" className="scene-label">
            Çizik • 7. saniyede
          </text>
          <line x1="198" y1="279" x2="314" y2="279" stroke="#e5d6b4" />
          <circle cx="220" cy="291" r="5.5" fill="none" stroke="#b07a1e" strokeWidth="1.6" />
          <path d="M217.5 291 l1.8 1.8 l3.2 -3.6" fill="none" stroke="#b07a1e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="230" y="295" className="scene-label gold">
            Monad Mühürlü
          </text>
        </g>
        {/* telefon */}
        {reduced ? (
          <g transform="translate(345 172)">
            <Phone blink={false} />
          </g>
        ) : (
          <g>
            <animateMotion dur={`${LOOP}s`} repeatCount="indefinite" path={ORBIT} />
            <Phone blink />
          </g>
        )}

      </g>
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
