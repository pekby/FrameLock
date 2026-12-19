// Akış adımları için küçük, renkli sahne çizimleri.
import { CAR_COLORS, CarTop } from './Cars'

const INK = '#1e1a3d'
const STAMP = '#836ef9'

function MiniPhone({ x, y, children }: { x: number; y: number; children?: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-20" y="-34" width="40" height="68" rx="8" fill={INK} />
      <rect x="-16" y="-28" width="32" height="54" rx="3" fill="#fff" />
      {children}
    </g>
  )
}

function Stamp({ x, y, r = 9 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#fff" stroke={STAMP} strokeWidth="2.5" />
      <circle cx={x} cy={y} r={r - 3.5} fill="none" stroke={STAMP} strokeWidth="1" />
      <path d={`M${x - 3.5} ${y} l2.5 2.5 l4.5 -5`} fill="none" stroke="#5a43e0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

/** 1. Teslimde çekin: aracın etrafında telefonla dönmek. */
export function ArtShoot() {
  return (
    <svg viewBox="0 0 200 120" className="art" aria-hidden="true">
      <ellipse cx="100" cy="60" rx="72" ry="44" fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="4 5" />
      <CarTop color={CAR_COLORS.coral} x={100} y={60} rotate={90} scale={0.72} scratch />
      <Stamp x={150} y={60} />
      <Stamp x={100} y={92} />
      <g transform="translate(172 60)">
        <rect x="-8" y="-13" width="16" height="26" rx="4" fill={INK} />
        <rect x="-5.5" y="-9" width="11" height="17" rx="1.5" fill={STAMP} />
        <circle r="2.6" cy="-0.5" fill="#ff3b4e" />
      </g>
    </svg>
  )
}

/** 2. Karşı taraf onaylar: QR'dan onaya. */
export function ArtAck() {
  const qr = [
    [0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2],
    [4, 0], [4, 2], [3, 3], [4, 4], [0, 4], [2, 4], [1, 3],
  ]
  return (
    <svg viewBox="0 0 200 120" className="art" aria-hidden="true">
      <MiniPhone x={58} y={60}>
        <g transform="translate(-12 -14)">
          {qr.map(([cx, cy]) => (
            <rect key={`${cx}-${cy}`} x={cx * 5} y={cy * 5} width="4.4" height="4.4" fill={INK} />
          ))}
        </g>
      </MiniPhone>
      <path d="M86 52 Q100 34 114 52" fill="none" stroke={INK} strokeWidth="1.8" strokeDasharray="3 4" />
      <path d="M110 47 l4 5 l-6 2" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <MiniPhone x={142} y={60}>
        <Stamp x={0} y={-2} r={11} />
      </MiniPhone>
    </svg>
  )
}

/** 3. İadede karşılaştırın: aynı araç, aynı çizik, iki kayıt. */
export function ArtCompare() {
  return (
    <svg viewBox="0 0 200 120" className="art" aria-hidden="true">
      <CarTop color={CAR_COLORS.coral} x={62} y={58} scale={0.74} scratch />
      <CarTop color={CAR_COLORS.coral} x={138} y={58} scale={0.74} scratch />
      <circle cx={79} cy={60} r="8" fill="none" stroke="#ffb000" strokeWidth="2.5" />
      <circle cx={155} cy={60} r="8" fill="none" stroke="#ffb000" strokeWidth="2.5" />
      <text x="62" y="114" textAnchor="middle" className="art-label">
        Teslim
      </text>
      <text x="138" y="114" textAnchor="middle" className="art-label">
        İade
      </text>
      <Stamp x={100} y={58} r={10} />
    </svg>
  )
}
