// Karşı taraf onayı: kaydı yapan cihaz dışındaki telefon, kapanmış kaydın kök özetini imzalar.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArtAck } from '../components/Art'
import Plate from '../components/Plate'
import { addressUrl, short, txUrl } from '../lib/chain'
import { assetRefOf, extractSid, normalizeAsset } from '../lib/muhur'
import { Sealer, type SealResult } from '../lib/sealer'
import { saveRecent } from '../lib/history'
import { KIND_LABEL, useSession } from '../lib/session'
import { fmtMon, getBalance, getBurner, requestFunding } from '../lib/wallet'

export default function Ack() {
  const { sid: sidParam } = useParams()
  const [search] = useSearchParams()
  const sid = sidParam ? extractSid(sidParam) : null
  const assetLabel = search.get('a') ?? ''
  const burner = useMemo(() => getBurner(), [])
  const { info, error, notFound } = useSession(sid)

  const [balance, setBalance] = useState<bigint | null>(null)
  const [funding, setFunding] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<SealResult | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const b = await getBalance(burner.address).catch(() => null)
    setBalance(b)
    return b
  }, [burner.address])

  useEffect(() => {
    refresh().then(async (b) => {
      if (b === 0n) {
        setFunding('Onay ücreti için testnet MON isteniyor…')
        try {
          await requestFunding(burner.address)
          setFunding(null)
        } catch (e) {
          setFunding(e instanceof Error ? e.message : String(e))
        }
        refresh()
      }
    })
  }, [burner.address, refresh])

  const approve = async () => {
    if (!sid || !info?.root) return
    setSending(true)
    setSendError(null)
    try {
      setSent(await new Sealer(burner, sid).acknowledge(info.root))
      saveRecent({ sid, kind: 'onay', asset: normalizeAsset(assetLabel), at: Date.now() })
    } catch (e) {
      setSendError(e instanceof Error ? e.message : String(e))
    } finally {
      setSending(false)
    }
  }

  if (!sid) return <section className="sheet narrow error">Onay linki hatalı.</section>

  const mine = info && info.owner.toLowerCase() === burner.address.toLowerCase()
  const ackedByMe = info?.ackBy && info.ackBy.toLowerCase() === burner.address.toLowerCase()
  const plateKnown = normalizeAsset(assetLabel).length > 0
  const plateMatch = info && plateKnown && assetRefOf(assetLabel) === info.assetRef

  return (
    <section className="sheet narrow ack">
      <div className="sheet-art teal">
        <ArtAck />
      </div>
      <h2>{info ? `${KIND_LABEL[info.kind]} kaydını onayla` : 'Kaydı onayla'}</h2>
      <p className="lead-sm">
        Kayıt yapılırken yanında bulundunuz ve videoyu gördünüz mü? Onayınız, bu kaydın kök özetini sizin cüzdanınızla zincire imzalar. Hasar
        hakkında karar vermez; "kayıt bu, ben de oradaydım" der.
      </p>

      {notFound && <div className="error">Bu kayıt zincirde bulunamadı.</div>}
      {error && <div className="error">{error}</div>}
      {!info && !notFound && !error && <div className="status">Zincirden okunuyor…</div>}

      {info && (
        <dl className="form-list">
          <div className="form-row">
            <dt className="form-label">Araç</dt>
            <dd className="form-field">
              {plateKnown ? <Plate label={assetLabel} /> : <span className="muted">Plaka linkte yok</span>}
              {plateKnown && <span className={plateMatch ? 'ok-text small' : 'bad-text small'}>{plateMatch ? 'Zincirdeki özetle eşleşiyor' : 'Zincirdeki özetle eşleşmiyor'}</span>}
            </dd>
          </div>
          <div className="form-row">
            <dt className="form-label">Süre</dt>
            <dd className="form-field">{info.closed ? `${info.count} saniye, her saniye ayrı mühürlü` : 'Kayıt sürüyor; bitince bu sayfa kendini günceller.'}</dd>
          </div>
          <div className="form-row">
            <dt className="form-label">Kaydeden</dt>
            <dd className="form-field">
              <a className="num" href={addressUrl(info.owner)} target="_blank" rel="noreferrer">
                {short(info.owner, 4)}
              </a>
            </dd>
          </div>
          {info.root && (
            <div className="form-row">
              <dt className="form-label">İmzalanacak özet</dt>
              <dd className="form-field num break">{short(info.root, 10)}</dd>
            </div>
          )}
        </dl>
      )}

      {info?.ackBy ? (
        <div className="ack-ok">
          <span className="stamp-mark" aria-hidden="true" />
          <div>
            <strong>{ackedByMe ? 'Onayınız zincirde' : 'Bu kayıt onaylanmış'}</strong>
            <div className="small">
              Onaylayan{' '}
              <a href={addressUrl(info.ackBy)} target="_blank" rel="noreferrer">
                {short(info.ackBy, 4)}
              </a>
              {sent && (
                <>
                  , {sent.latencyMs} ms içinde,{' '}
                  <a href={txUrl(sent.txHash)} target="_blank" rel="noreferrer">
                    işlemi explorer'da aç
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      ) : mine ? (
        <div className="form-error">Bu kaydı bu cihaz yaptı. Onayı karşı tarafın kendi telefonundan verin.</div>
      ) : (
        info?.closed && (
          <div className="ack-action">
            <button className="btn primary big" disabled={sending || !balance} onClick={approve}>
              {sending ? 'İmzalanıyor…' : 'Gördüm, onaylıyorum'}
            </button>
            <span className="muted small">
              Cüzdan bu tarayıcıda oluşturuldu, bakiye {balance === null ? '…' : fmtMon(balance)}. Ücreti Mühür karşılar.
            </span>
          </div>
        )
      )}
      {funding && <p className="muted small">{funding}</p>}
      {sendError && <div className="error">{sendError}</div>}

      <p className="small">
        <Link to={`/v/${sid}${plateKnown ? `?a=${normalizeAsset(assetLabel)}` : ''}`}>Kaydı ve videoyu doğrula</Link>
      </p>
    </section>
  )
}
