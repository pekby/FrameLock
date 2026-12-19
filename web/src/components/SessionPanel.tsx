// Bir Mühür oturumunun zincir kaydı + dosya doğrulaması. Doğrulama ve karşılaştırma sayfaları kullanır.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Hex } from 'viem'
import { addressUrl, blockUrl, short } from '../lib/chain'
import { assetRefOf, dedupeSeals, normalizeAsset, spaced, verifyBytes, type VerifyResult } from '../lib/muhur'
import { KIND_IADE, KIND_LABEL, recordedFiles, useSession, type OnChainSession } from '../lib/session'

const VERDICT_TEXT: Record<VerifyResult['verdict'], { title: string; tone: 'ok' | 'bad' | 'warn' }> = {
  intact: { title: 'Video mühürle birebir aynı', tone: 'ok' },
  tampered: { title: 'Video değiştirilmiş', tone: 'bad' },
  truncated: { title: 'Videonun sonu kesilmiş', tone: 'bad' },
  extended: { title: 'Videoya sonradan veri eklenmiş', tone: 'bad' },
  gap: { title: 'Bazı saniyeler mühürlenmemiş', tone: 'warn' },
}

function tamperedText(r: VerifyResult): string {
  if (r.firstBad === null) return 'Parçalar eşleşiyor ama kök özet tutmuyor.'
  const bad = r.seconds.filter((x) => x.status !== 'ok').map((x) => x.index)
  const allAfter = r.seconds.filter((x) => x.index >= (r.firstBad as number)).every((x) => x.status !== 'ok')
  if (allAfter && bad.length > 1) return `${r.firstBad}. saniyeden itibaren zincirdeki mühürle uyuşmuyor.`
  const okCount = r.seconds.length - bad.length
  const list = bad.length <= 6 ? bad.map((i) => `${i}.`).join(', ') : `${bad.slice(0, 6).map((i) => `${i}.`).join(', ')}…`
  return `${list} saniye değiştirilmiş; diğer ${okCount} saniye zincirdeki mühürle eşleşiyor.`
}

export function AssetLine({ info, label }: { info: OnChainSession; label: string | null }) {
  if (label && normalizeAsset(label)) {
    const match = assetRefOf(label) === info.assetRef
    return (
      <span className={`chip ${match ? 'ok' : 'bad'}`}>
        {normalizeAsset(label)} {match ? '✓ zincirdeki özetle eşleşiyor' : '✗ zincirdeki özetle eşleşmiyor'}
      </span>
    )
  }
  return <span className="chip mono">Varlık özeti {short(info.assetRef, 4)}</span>
}

export function AckLine({ info }: { info: OnChainSession }) {
  if (!info.closed) return <span className="chip warn">Kayıt sürüyor</span>
  if (info.ackBy)
    return (
      <a className="chip ok" href={addressUrl(info.ackBy)} target="_blank" rel="noreferrer">
        ✓ Karşı taraf onayladı: {short(info.ackBy, 4)}
      </a>
    )
  return <span className="chip warn">Karşı taraf onayı bekleniyor</span>
}

interface Props {
  sid: Hex
  assetLabel: string | null
  /** Karşılaştırma görünümünde başlık ("Teslim" / "İade"). */
  title?: string
  compact?: boolean
  onInfo?: (info: OnChainSession | null) => void
}

export default function SessionPanel({ sid, assetLabel, title, compact, onInfo }: Props) {
  const { info, seals: rawSeals, windows, progress, error, notFound } = useSession(sid)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [autoLoaded, setAutoLoaded] = useState(false)
  const [original, setOriginal] = useState<File | null>(null)
  const [tamperedSec, setTamperedSec] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    onInfo?.(info)
  }, [info, onInfo])

  const checkFile = useCallback(
    async (file: File) => {
      if (!info || !rawSeals) return
      setChecking(true)
      setResult(null)
      setFileUrl((old) => {
        if (old) URL.revokeObjectURL(old)
        return URL.createObjectURL(file)
      })
      setFileName(file.name)
      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        setResult(await verifyBytes(bytes, rawSeals, info.root, info.count))
      } finally {
        setChecking(false)
      }
    },
    [info, rawSeals],
  )

  /** Demo: doğrulanmış dosyanın bir saniyesinde 16 baytı değiştirip yeniden doğrular. Zincirdeki mühür değişmez. */
  const tamper = useCallback(async () => {
    if (!original || !rawSeals) return
    const seals = dedupeSeals(rawSeals).sort((a, b) => a.index - b.index)
    if (seals.length < 2) return
    const k = Math.min(3, seals.length - 1)
    const bytes = new Uint8Array(await original.arrayBuffer())
    const start = seals.slice(0, k).reduce((sum, x) => sum + x.size, 0) + Math.floor(seals[k].size / 2)
    for (let i = start; i < Math.min(start + 16, bytes.length); i++) bytes[i] ^= 0xff
    setTamperedSec(k)
    await checkFile(new File([bytes], `kurcalanmis-${original.name}`, { type: original.type }))
  }, [original, rawSeals, checkFile])

  const restore = useCallback(async () => {
    if (!original) return
    setTamperedSec(null)
    await checkFile(original)
  }, [original, checkFile])

  // Bu sekmede kaydedilen dosya varsa otomatik doğrula.
  useEffect(() => {
    const f = recordedFiles.get(sid)
    if (f && rawSeals && !autoLoaded) {
      setAutoLoaded(true)
      setOriginal(f)
      checkFile(f)
    }
  }, [sid, rawSeals, autoLoaded, checkFile])

  const statusOf = useMemo(() => {
    const m = new Map<number, string>()
    result?.seconds.forEach((s) => m.set(s.index, s.status))
    return m
  }, [result])

  const seek = (sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = sec
      videoRef.current.play().catch(() => {})
    }
  }

  const verdict = result ? VERDICT_TEXT[result.verdict] : null
  const seals = rawSeals ? [...rawSeals].sort((a, b) => a.index - b.index) : []

  return (
    <div className="session-panel">
      <section className="panel">
        <div className="verify-head">
          <div>
            <div className="eyebrow">{title ?? (info ? `${KIND_LABEL[info.kind]} kaydı` : 'Mühür kaydı')}</div>
            <h2 className="mono break">{short(sid, compact ? 6 : 10)}</h2>
          </div>
          {info && (
            <div className="chips">
              <span className="chip">{KIND_LABEL[info.kind]}</span>
              {info.closed && <span className="chip">{info.count} saniye</span>}
              <AckLine info={info} />
            </div>
          )}
        </div>

        {notFound && <div className="error">Bu oturum zincirde bulunamadı. Link doğru mu, kontrat adresi aynı mı?</div>}
        {error && <div className="error">{error}</div>}
        {!info && !notFound && !error && <div className="status">Zincirden okunuyor…</div>}
        {info && info.closed && !rawSeals && <div className="status">Mühürler okunuyor… %{Math.round(progress * 100)}</div>}

        {info && (
          <>
            <div className="chips asset-row">
              <AssetLine info={info} label={assetLabel} />
              {info.pair && (
                <Link className="chip" to={`/v/${info.pair}${assetLabel ? `?a=${normalizeAsset(assetLabel)}` : ''}`}>
                  {info.kind === KIND_IADE ? 'Bağlı teslim kaydını aç' : 'Bu teslimin iadesini aç'}
                </Link>
              )}
            </div>
            <dl className="facts">
              <div>
                <dt>Kaydeden</dt>
                <dd>
                  <a className="mono" href={addressUrl(info.owner)} target="_blank" rel="noreferrer">
                    {short(info.owner, 4)}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Açılış bloğu</dt>
                <dd>
                  <a className="mono" href={blockUrl(info.openBlock)} target="_blank" rel="noreferrer">
                    #{info.openBlock.toString()}
                  </a>
                </dd>
              </div>
              <div>
                <dt>Kapanış bloğu</dt>
                <dd className="mono">
                  {info.closeBlock ? (
                    <a href={blockUrl(info.closeBlock)} target="_blank" rel="noreferrer">
                      #{info.closeBlock.toString()}
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              {!compact && (
                <div>
                  <dt>Kök özet</dt>
                  <dd className="mono">{info.root ? short(info.root, 6) : '—'}</dd>
                </div>
              )}
            </dl>
          </>
        )}
      </section>

      {info && rawSeals && (
        <section className="panel">
          <h3>Videoyu kontrol et</h3>
          <label
            className={`drop ${dragOver ? 'over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              const f = e.dataTransfer.files?.[0]
              if (f) {
                setOriginal(f)
                setTamperedSec(null)
                checkFile(f)
              }
            }}
          >
            <input
              type="file"
              accept="video/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) {
                  setOriginal(f)
                  setTamperedSec(null)
                  checkFile(f)
                }
              }}
            />
            <strong>{fileName ?? 'Video dosyasını buraya bırakın ya da seçin'}</strong>
            <span className="muted small">
              {autoLoaded ? 'Bu sekmede kaydedilen dosya otomatik yüklendi. ' : ''}Dosya hiçbir yere yüklenmez; özet bu tarayıcıda hesaplanır.
            </span>
          </label>

          {checking && <div className="status">Saniye saniye karşılaştırılıyor…</div>}

          {verdict && result && (
            <div className={`verdict ${verdict.tone}`}>
              <div className="verdict-title">{verdict.title}</div>
              <div className="verdict-detail">
                {result.verdict === 'intact' &&
                  `${result.seconds.length} saniyenin tamamı zincirdeki mühürle eşleşiyor${result.rootOk ? ', kök özet de doğrulandı' : ''}.`}
                {result.verdict === 'tampered' && tamperedText(result)}
                {result.verdict === 'truncated' && `${result.firstBad}. saniyeden sonrası dosyada yok.`}
                {result.verdict === 'extended' && `Mühürlü ${result.seconds.length} saniyeden sonra ${result.extraBytes} bayt fazladan veri var.`}
                {result.verdict === 'gap' && `${result.firstGap}. saniye zincire mühürlenmemiş; sonrası doğrulanamıyor.`}
              </div>
            </div>
          )}

          {result && original && (result.verdict === 'intact' || tamperedSec !== null) && (
            <div className="tamper-demo">
              {tamperedSec === null ? (
                <button className="btn small" onClick={tamper}>
                  Demo: bir saniyeyi kurcala ve tekrar doğrula
                </button>
              ) : (
                <>
                  <span className="muted small">
                    Demo: dosyanın {tamperedSec}. saniyesinde 16 bayt değiştirildi; zincirdeki mühür aynı kaldı.
                  </span>
                  <button className="btn small ghost" onClick={restore}>
                    Orijinal dosyaya dön
                  </button>
                </>
              )}
            </div>
          )}

          {fileUrl && <video ref={videoRef} src={fileUrl} controls playsInline className="verify-video" />}

          <h3 className="mt">Saniye saniye zincir kaydı</h3>
          <div className="seconds">
            {seals.map((s) => {
              const st = statusOf.get(s.index)
              return (
                <button
                  key={`${s.index}-${s.logIndex}`}
                  className={`sec ${st ?? 'sealed'}`}
                  onClick={() => seek(s.index)}
                  title={`Saniye ${s.index}, blok ${s.blockNumber}, ${s.chunkHash}`}
                >
                  <span className="sec-i">{s.index}</span>
                  <span className="sec-ms">#{(s.blockNumber % 10_000n).toString()}</span>
                </button>
              )
            })}
          </div>
          <div className="legend small muted">
            <span>
              <span className="lg sealed" /> zincirde
            </span>
            <span>
              <span className="lg ok" /> dosyayla eşleşiyor
            </span>
            <span>
              <span className="lg mismatch" /> değiştirilmiş
            </span>
            <span>
              <span className="lg missing" /> eksik
            </span>
          </div>
        </section>
      )}

      {info && windows.length > 0 && (
        <section className="panel">
          <h3>Canlılık kodları</h3>
          {!compact && (
            <p className="muted small">
              Kayıt sırasında ekranda son Monad bloğundan türetilen bir kod gösterildi; kâğıda yazılıp kadraja tutulması ve sesli okunması
              istendi. Kod, blok üretilmeden önce bilinemez. Videoda doğru kodu görüyorsanız o saniyeler{' '}
              <strong>kod bloğu ile mühür bloğu arasında</strong> çekilmiştir.
            </p>
          )}
          <div className="windows">
            {windows.map((w) => (
              <button key={w.challengeBlock.toString()} className="window" onClick={() => seek(w.fromIndex)}>
                <div className="window-code">{w.code ? spaced(w.code) : '????'}</div>
                <div className="window-meta">
                  <div>
                    Saniye {w.fromIndex}–{w.toIndex}
                  </div>
                  <div className="muted small">
                    Kod bloğu {w.challengeBlock.toString()}, ilk mühür bloğu {w.firstSealBlock.toString()}
                  </div>
                  <div className="small">
                    Dar pencere: <strong>{w.firstWindowBlocks.toString()} blok</strong>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
