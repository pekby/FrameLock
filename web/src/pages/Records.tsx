// Kayıtlarım: bu cihazda yapılan teslim/iade kayıtları ve verilen onaylar. Liste tarayıcıda tutulur;
// her kaydın onay ve eşleşme durumu zincirden okunur.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Plate from '../components/Plate'
import { addressUrl, short } from '../lib/chain'
import { listRecent, type RecentSession } from '../lib/history'
import { KIND_IADE, readSession, recordedFiles, type OnChainSession } from '../lib/session'

const KIND_TEXT: Record<RecentSession['kind'], string> = { teslim: 'Teslim', iade: 'İade', onay: 'Onay verdim' }

function when(at: number) {
  return new Date(at).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

function Status({ r, info }: { r: RecentSession; info: OnChainSession | null | undefined }) {
  if (info === undefined) return <span className="chip">Zincirden okunuyor…</span>
  if (info === null) return <span className="chip bad">Zincirde bulunamadı</span>
  return (
    <>
      {!info.closed && <span className="chip warn">Kayıt kapanmamış</span>}
      {info.closed && <span className="chip">{info.count} saniye</span>}
      {info.closed &&
        (info.ackBy ? (
          <a className="chip ok" href={addressUrl(info.ackBy)} target="_blank" rel="noreferrer">
            {r.kind === 'onay' ? '✓ Onayınız zincirde' : `✓ Karşı taraf onayladı: ${short(info.ackBy, 4)}`}
          </a>
        ) : (
          <span className="chip warn">Onay bekleniyor</span>
        ))}
      {r.kind === 'teslim' && (info.pair ? <span className="chip ok">İadesi kaydedildi</span> : <span className="chip">İade bekleniyor</span>)}
    </>
  )
}

export default function Records() {
  const [items] = useState<RecentSession[]>(() => listRecent())
  const [info, setInfo] = useState<Record<string, OnChainSession | null>>({})

  useEffect(() => {
    let cancelled = false
    for (const r of items) {
      readSession(r.sid)
        .then((i) => !cancelled && setInfo((m) => ({ ...m, [r.sid]: i })))
        .catch(() => !cancelled && setInfo((m) => ({ ...m, [r.sid]: null })))
    }
    return () => {
      cancelled = true
    }
  }, [items])

  return (
    <div className="records">
      <header className="records-head">
        <h1>Kayıtlarım</h1>
        <p className="muted">
          Bu cihazda yaptığınız teslim ve iade kayıtları ile verdiğiniz onaylar. Liste bu tarayıcıda tutulur; kayıtların kendisi ve onay
          durumları zincirden okunur. Videoları galerinizde saklayın: doğrulama için dosyanın kendisi gerekir.
        </p>
      </header>

      {items.length === 0 ? (
        <section className="sheet empty">
          <h3>Henüz kayıt yok</h3>
          <p className="muted">İlk teslim kaydınızı yaptığınızda burada görünecek.</p>
          <Link className="btn primary" to="/kaydet">
            Teslim kaydı başlat
          </Link>
        </section>
      ) : (
        <ul className="record-list">
          {items.map((r) => {
            const i = info[r.sid]
            const aq = r.asset ? `a=${r.asset}` : ''
            const compareSid = i ? (i.kind === KIND_IADE ? i.pair : i.pair ? r.sid : null) : null
            return (
              <li key={r.sid} className="sheet record-item">
                <div className="record-main-line">
                  <span className={`kind-badge ${r.kind}`}>{KIND_TEXT[r.kind]}</span>
                  {r.asset ? <Plate label={r.asset} /> : <span className="muted">Plakasız</span>}
                  <span className="muted small">{when(r.at)}</span>
                  {recordedFiles.has(r.sid) && <span className="chip">Video bu sekmede açık</span>}
                </div>
                <div className="chips">
                  <Status r={r} info={i} />
                </div>
                <div className="record-actions">
                  <Link className="btn small" to={`/v/${r.sid}${aq ? `?${aq}` : ''}`}>
                    Doğrula
                  </Link>
                  {compareSid && (
                    <Link className="btn small" to={`/karsilastir/${compareSid}${aq ? `?${aq}` : ''}`}>
                      Teslim ve iadeyi karşılaştır
                    </Link>
                  )}
                  {r.kind === 'teslim' && i && i.closed && !i.pair && (
                    <Link className="btn small primary" to={`/kaydet?tur=iade&teslim=${r.sid}${aq ? `&${aq}` : ''}`}>
                      İade kaydı yap
                    </Link>
                  )}
                  {r.kind !== 'onay' && i && i.closed && !i.ackBy && (
                    <Link className="btn small ghost" to={`/v/${r.sid}${aq ? `?${aq}` : ''}`}>
                      Onay QR'ını göster
                    </Link>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
