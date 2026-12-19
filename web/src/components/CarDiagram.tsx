// Çekim krokisi: kuşbakışı araç ve etrafında 6 çekim noktası. Kayıt sırasında sıradaki nokta vurgulanır.
import { CAR_COLORS, CarTop } from './Cars'

export const SHOTS = [
  { label: 'Ön', detail: 'tampon, kaput, farlar', x: 150, y: 22 },
  { label: 'Sağ yan', detail: 'kapılar, çamurluklar, jantlar', x: 238, y: 112 },
  { label: 'Arka', detail: 'tampon, bagaj, stoplar', x: 150, y: 202 },
  { label: 'Sol yan', detail: 'kapılar, çamurluklar, jantlar', x: 62, y: 112 },
  { label: 'İç mekân', detail: 'koltuklar, tavan döşemesi', x: 150, y: 128 },
  { label: 'Gösterge', detail: 'kilometre ve yakıt', x: 150, y: 84 },
] as const

/** Her çekim noktası için saniye (6 x 5 sn = 30 sn; her nokta kendi canlılık koduyla). */
export const SECONDS_PER_SHOT = 5

interface Props {
  /** Şu an çekilen nokta (0-5); kayıt dışında null */
  active: number | null
  /** Tamamlanan nokta sayısı */
  done: number
  color?: string
}

export default function CarDiagram({ active, done, color = CAR_COLORS.coral }: Props) {
  return (
    <div className="diagram">
      <svg viewBox="0 0 300 224" className="diagram-svg" role="img" aria-label="Aracın etrafındaki çekim noktaları">
        <ellipse cx="150" cy="112" rx="92" ry="94" fill="none" stroke="var(--rule-strong)" strokeDasharray="4 6" />
        <CarTop color={color} x={150} y={112} scale={1.45} />
        {SHOTS.map((s, i) => {
          const state = i < done ? 'done' : i === active ? 'active' : 'todo'
          return (
            <g key={s.label} className={`mark ${state}`} transform={`translate(${s.x} ${s.y})`}>
              {state === 'active' && <circle className="mark-pulse" r="13" />}
              <circle className="mark-dot" r="13" />
              {state === 'done' ? (
                <path d="M-5 0 l3.5 3.5 l6.5 -7" className="mark-check" />
              ) : (
                <text className="mark-num" textAnchor="middle" dy="4.5">
                  {i + 1}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <ol className="diagram-list">
        {SHOTS.map((s, i) => (
          <li key={s.label} className={i < done ? 'done' : i === active ? 'active' : ''}>
            <strong>{s.label}</strong>
            <span>{s.detail}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
