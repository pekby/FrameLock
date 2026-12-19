// Teslim ve iade kayıtlarını yan yana açar. Kontrat iki kaydı birbirine bağladığı için tek link yeter.
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import type { Hex } from 'viem'
import { ArtCompare } from '../components/Art'
import Plate from '../components/Plate'
import SessionPanel from '../components/SessionPanel'
import { extractSid, normalizeAsset } from '../lib/muhur'
import { KIND_TESLIM, readSession, type OnChainSession } from '../lib/session'

export default function Compare() {
  const { sid: sidParam } = useParams()
  const [search] = useSearchParams()
  const sid = sidParam ? extractSid(sidParam) : null
  const assetLabel = search.get('a')
  const [base, setBase] = useState<OnChainSession | null | undefined>(undefined)

  useEffect(() => {
    if (!sid) return
    let cancelled = false
    let timer: number | null = null
    const tick = async () => {
      const i = await readSession(sid).catch(() => null)
      if (cancelled) return
      setBase(i)
      if (i && !i.pair) timer = window.setTimeout(tick, 2000)
    }
    tick()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [sid])

  if (!sid) return <section className="sheet narrow error">Link hatalı.</section>
  if (base === undefined) return <div className="status">Zincirden okunuyor…</div>
  if (base === null) return <section className="sheet narrow error">Bu kayıt zincirde bulunamadı.</section>

  const teslim: Hex | null = base.kind === KIND_TESLIM ? sid : base.pair
  const iade: Hex | null = base.kind === KIND_TESLIM ? base.pair : sid
  const aq = assetLabel && normalizeAsset(assetLabel) ? `a=${normalizeAsset(assetLabel)}` : ''

  return (
    <div className="compare-page">
      <header className="compare-head">
        <div className="compare-art sun">
          <ArtCompare />
        </div>
        <h1>Teslim ve iade</h1>
        {assetLabel && <Plate label={assetLabel} size="lg" />}
        <p className="muted">
          İki kaydı aynı varlık özeti bağlar. Kontrat iadeyi yalnızca kapanmış ve aynı plakalı bir teslime bağlar; her teslimin tek bir iadesi olur.
          Bir hasar iddiasında iki videoda aynı yerin hangi saniyede göründüğünü buradan gösterin.
        </p>
      </header>
      <div className="compare">
        {teslim ? <SessionPanel sid={teslim} assetLabel={assetLabel} title="Teslim" compact /> : <div className="sheet">Teslim kaydı bulunamadı.</div>}
        {iade ? (
          <SessionPanel sid={iade} assetLabel={assetLabel} title="İade" compact />
        ) : (
          <div className="sheet empty">
            <h3>İade henüz kaydedilmedi</h3>
            <p className="muted">İade günü aynı plakayla bir kayıt açın; bu sayfa kendini günceller.</p>
            <Link className="btn primary" to={`/kaydet?tur=iade&teslim=${teslim}${aq ? `&${aq}` : ''}`}>
              İade kaydı yap
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
