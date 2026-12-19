import { useCallback, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AckQr from '../components/AckQr'
import SessionPanel from '../components/SessionPanel'
import { extractSid, normalizeAsset } from '../lib/muhur'
import { KIND_IADE, KIND_TESLIM, type OnChainSession } from '../lib/session'

export default function Verify() {
  const { sid: sidParam } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const sid = sidParam ? extractSid(sidParam) : null
  const assetLabel = search.get('a')
  const [linkInput, setLinkInput] = useState('')
  const [info, setInfo] = useState<OnChainSession | null>(null)
  const onInfo = useCallback((i: OnChainSession | null) => setInfo(i), [])

  if (!sid) {
    return (
      <section className="panel narrow">
        <h2>Bir kaydı doğrula</h2>
        <p className="muted">Mühür ile yapılan teslim ya da iade kaydının linkini yapıştırın.</p>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            const found = extractSid(linkInput)
            if (!found) return
            const a = linkInput.match(/[?&]a=([A-Za-z0-9]+)/)?.[1]
            navigate(`/v/${found}${a ? `?a=${a}` : ''}`)
          }}
        >
          <input className="input" placeholder="https://…/#/v/0x…" value={linkInput} onChange={(e) => setLinkInput(e.target.value)} />
          <button className="btn primary" type="submit">
            Aç
          </button>
        </form>
        {sidParam && <div className="error">Link eksik ya da hatalı.</div>}
      </section>
    )
  }

  const aq = assetLabel && normalizeAsset(assetLabel) ? `a=${normalizeAsset(assetLabel)}` : ''
  const handoverSid = info ? (info.kind === KIND_TESLIM ? sid : info.pair) : null

  return (
    <div className="verify">
      <SessionPanel sid={sid} assetLabel={assetLabel} onInfo={onInfo} />

      {info && info.closed && (
        <section className="panel actions-panel">
          <div className="actions-grid">
            {!info.ackBy && (
              <div>
                <h3>Karşı taraf onayı</h3>
                <p className="muted small">Kaydı yapan cihaz dışındaki bir telefon bu QR'ı okutup kök özeti imzalayabilir.</p>
                <AckQr sid={sid} assetQuery={aq} />
              </div>
            )}
            <div>
              <h3>{info.kind === KIND_TESLIM ? 'İade' : 'Karşılaştırma'}</h3>
              {info.kind === KIND_TESLIM && !info.pair && (
                <>
                  <p className="muted small">İade günü aynı plakayla yeni bir kayıt açın; kontrat onu bu teslim kaydına bağlar.</p>
                  <Link className="btn primary" to={`/kaydet?tur=iade&teslim=${sid}${aq ? `&${aq}` : ''}`}>
                    Bu araç için iade kaydı yap
                  </Link>
                </>
              )}
              {handoverSid && (info.kind === KIND_IADE || info.pair) && (
                <>
                  <p className="muted small">Teslim ve iade kayıtlarını yan yana açıp saniye saniye karşılaştırın.</p>
                  <Link className="btn primary" to={`/karsilastir/${handoverSid}${aq ? `?${aq}` : ''}`}>
                    Teslim ve iadeyi karşılaştır
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      <p className="muted small center">
        <Link to="/kaydet">Yeni teslim kaydı başlat</Link>
      </p>
    </div>
  )
}
