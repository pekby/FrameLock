import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { zeroHash, type Hex } from 'viem'
import AckQr from '../components/AckQr'
import CarDiagram, { SECONDS_PER_SHOT, SHOTS } from '../components/CarDiagram'
import Plate from '../components/Plate'
import { addressUrl, publicClient, REGISTRY, short, txUrl } from '../lib/chain'
import { listRecent, saveRecent } from '../lib/history'
import { useLatestBlock } from '../lib/hooks'
import { assetRefOf, challengeCode, extractSid, newSessionId, normalizeAsset, rootOf, sha256, spaced } from '../lib/muhur'
import { Sealer, type SealResult } from '../lib/sealer'
import { KIND_TESLIM, kindNum, readSession, recordedFiles, useSession, type KindName, type OnChainSession } from '../lib/session'
import { fmtMon, fundFromInjected, getBalance, getBurner, requestFunding } from '../lib/wallet'

const MAX_SECONDS = 60
/** Kod 20 saniyede bir değişir: kâğıda yazıp kadraja tutmaya vakit kalsın (60 sn kayıtta 3 kod). */
const CHALLENGE_EVERY = 20
const MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
]

type Phase = 'setup' | 'ready' | 'opening' | 'recording' | 'closing' | 'done' | 'error'

interface SecondRow {
  index: number
  size: number
  hash: Hex
  status: 'sending' | 'sealed' | 'failed'
  latencyMs?: number
  blockNumber?: bigint
  txHash?: Hex
  challengeBlock: bigint
}

interface Challenge {
  block: bigint
  code: string
  fromIndex: number
}

interface Done {
  sid: Hex
  url: string
  file: File
  root: Hex
  assetQuery: string
}

/**
 * Kayıt sonrası oynatıcı. MediaRecorder'ın WebM dosyasında süre bilgisi olmadığından (Infinity) bazı
 * tarayıcılar siyah ekran gösterir; süreyi hesaplatıp ilk kareye konumlanır.
 */
function PlaybackVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const onMeta = () => {
      if (!Number.isFinite(v.duration)) {
        const onTime = () => {
          v.removeEventListener('timeupdate', onTime)
          v.currentTime = 0.1
        }
        v.addEventListener('timeupdate', onTime)
        v.currentTime = 1e101
      } else {
        v.currentTime = 0.1
      }
    }
    v.addEventListener('loadedmetadata', onMeta)
    return () => v.removeEventListener('loadedmetadata', onMeta)
  }, [src])
  return <video ref={ref} src={src} controls playsInline preload="auto" className="camera-video playback" />
}

function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

/** İade için seçilen teslim kaydının uygunluğu. */
function pairProblem(info: OnChainSession | null | undefined, assetLabel: string): string | null {
  if (info === undefined) return 'Teslim kaydı okunuyor…'
  if (info === null) return 'Bu teslim kaydı zincirde bulunamadı.'
  if (info.kind !== KIND_TESLIM) return 'Seçilen kayıt bir teslim kaydı değil.'
  if (!info.closed) return 'Teslim kaydı henüz kapanmamış.'
  if (info.pair) return 'Bu teslimin iadesi zaten kaydedilmiş.'
  if (normalizeAsset(assetLabel) && assetRefOf(assetLabel) !== info.assetRef) return 'Plaka, teslim kaydındakiyle uyuşmuyor.'
  return null
}

export default function Record() {
  const burner = useMemo(() => getBurner(), [])
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const { block, blockRef, blocksPerSec } = useLatestBlock(true)

  // --- form ---
  const [kind, setKind] = useState<KindName>(search.get('tur') === 'iade' ? 'iade' : 'teslim')
  const [assetLabel, setAssetLabel] = useState(search.get('a') ?? '')
  const [pairInput, setPairInput] = useState(search.get('teslim') ?? '')
  const pairSid = kind === 'iade' ? extractSid(pairInput) : null
  const [pairInfo, setPairInfo] = useState<OnChainSession | null | undefined>(undefined)
  const recentHandovers = useMemo(() => listRecent().filter((r) => r.kind === 'teslim'), [])

  const [phase, setPhase] = useState<Phase>('setup')
  const [error, setError] = useState<string | null>(null)
  const [balance, setBalance] = useState<bigint | null>(null)
  const [needed, setNeeded] = useState<bigint | null>(null)
  const [funding, setFunding] = useState<string | null>(null)
  const [rows, setRows] = useState<SecondRow[]>([])
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [openInfo, setOpenInfo] = useState<SealResult | null>(null)
  const [closeInfo, setCloseInfo] = useState<SealResult | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [done, setDone] = useState<Done | null>(null)
  const [copied, setCopied] = useState(false)
  const live = useSession(done?.sid ?? null)

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const sealerRef = useRef<Sealer | null>(null)
  const blobsRef = useRef<Blob[]>([])
  const hashesRef = useRef<Hex[]>([])
  const sizesRef = useRef<number[]>([])
  const chBlocksRef = useRef<bigint[]>([])
  const challengeRef = useRef<Challenge | null>(null)
  const nextIndex = useRef(0)
  const processing = useRef<Promise<void>>(Promise.resolve())
  const mimeRef = useRef('')
  const startedAt = useRef(0)
  const stopTimer = useRef<number | null>(null)
  const failedRef = useRef<Set<number>>(new Set())
  const formRef = useRef({ kind, assetLabel })
  formRef.current = { kind, assetLabel }
  /** Makbuzlardan öğrenilen en taze blok (yoklamadan genelde daha yeni). */
  const receiptBlockRef = useRef<{ number: bigint; hash: Hex } | null>(null)

  // --- iade için teslim kaydını oku ---
  useEffect(() => {
    if (!pairSid || !REGISTRY) {
      setPairInfo(undefined)
      return
    }
    let cancelled = false
    setPairInfo(undefined)
    readSession(pairSid)
      .then((i) => !cancelled && setPairInfo(i))
      .catch(() => !cancelled && setPairInfo(null))
    return () => {
      cancelled = true
    }
  }, [pairSid])

  const assetOk = normalizeAsset(assetLabel).length >= 2
  const pairMsg = kind === 'iade' ? (pairSid ? pairProblem(pairInfo, assetLabel) : 'Teslim kaydını seçin ya da linkini yapıştırın.') : null
  const formOk = assetOk && !pairMsg

  // --- bakiye ---
  const refreshBalance = useCallback(async () => {
    try {
      const [b, fees] = await Promise.all([getBalance(burner.address), publicClient.estimateFeesPerGas()])
      setBalance(b)
      setNeeded(Sealer.estimateCost(MAX_SECONDS, 45_000n, fees.maxFeePerGas))
      return b
    } catch (e) {
      setError(`Monad ağına ulaşılamadı: ${e instanceof Error ? e.message : String(e)}`)
      return null
    }
  }, [burner.address])

  const fundViaApi = useCallback(async () => {
    setFunding('Testnet MON isteniyor…')
    try {
      const r = await requestFunding(burner.address)
      setFunding(r.funded ? 'Cüzdan dolduruldu.' : (r.message ?? 'Bakiye zaten yeterli.'))
    } catch (e) {
      setFunding(e instanceof Error ? e.message : String(e))
    }
    await refreshBalance()
  }, [burner.address, refreshBalance])

  const fundViaWallet = useCallback(async () => {
    setFunding('Cüzdan eklentisinde onay bekleniyor…')
    try {
      const hash = await fundFromInjected(burner.address)
      setFunding('Gönderildi, onay bekleniyor…')
      await publicClient.waitForTransactionReceipt({ hash })
      setFunding('Cüzdan dolduruldu.')
    } catch (e) {
      setFunding(e instanceof Error ? e.message : String(e))
    }
    await refreshBalance()
  }, [burner.address, refreshBalance])

  useEffect(() => {
    if (!REGISTRY) return
    refreshBalance().then((b) => {
      if (b !== null && b === 0n) fundViaApi()
    })
  }, [refreshBalance, fundViaApi])

  const hasFunds = balance !== null && needed !== null && balance >= needed

  // --- kamera ---
  const startCamera = useCallback(async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Bu tarayıcı kamera erişimini desteklemiyor. Sayfayı HTTPS üzerinden açın.')
      return
    }
    mimeRef.current = pickMime()
    if (!mimeRef.current) {
      setError('Bu tarayıcı video kaydını (MediaRecorder) desteklemiyor.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setPhase('ready')
    } catch (e) {
      setError(`Kamera açılamadı: ${e instanceof Error ? e.message : String(e)}`)
    }
  }, [])

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
      if (stopTimer.current) clearInterval(stopTimer.current)
    },
    [],
  )

  // --- canlılık kodu ---
  const noteReceipt = useCallback((r: SealResult) => {
    const cur = receiptBlockRef.current
    if (!cur || r.blockNumber > cur.number) receiptBlockRef.current = { number: r.blockNumber, hash: r.blockHash }
  }, [])

  const rotateChallenge = useCallback(
    (fromIndex: number) => {
      const polled = blockRef.current
      const fromReceipt = receiptBlockRef.current
      const b = fromReceipt && (!polled || fromReceipt.number > polled.number) ? fromReceipt : polled
      if (!b) return
      const prev = challengeRef.current
      if (prev && b.number <= prev.block) return
      const c: Challenge = { block: b.number, code: challengeCode(b.hash), fromIndex }
      challengeRef.current = c
      setChallenge(c)
    },
    [blockRef],
  )

  // --- parça işleme (sıra korunur) ---
  const handleChunk = useCallback(
    async (blob: Blob) => {
      if (blob.size === 0) return
      const index = nextIndex.current++
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const hash = await sha256(bytes)
      blobsRef.current[index] = blob
      hashesRef.current[index] = hash
      sizesRef.current[index] = bytes.length
      const challengeBlock = challengeRef.current?.block ?? 0n
      chBlocksRef.current[index] = challengeBlock

      setRows((r) => [...r, { index, size: bytes.length, hash, status: 'sending', challengeBlock }])
      if ((index + 1) % CHALLENGE_EVERY === 0) rotateChallenge(index + 1)

      const sealer = sealerRef.current!
      sealer
        .seal(index, hash, bytes.length, challengeBlock)
        .then((res) => {
          noteReceipt(res)
          setRows((r) =>
            r.map((x) =>
              x.index === index ? { ...x, status: 'sealed', latencyMs: res.latencyMs, blockNumber: res.blockNumber, txHash: res.txHash } : x,
            ),
          )
        })
        .catch(() => {
          failedRef.current.add(index)
          setRows((r) => r.map((x) => (x.index === index ? { ...x, status: 'failed' } : x)))
        })
    },
    [rotateChallenge, noteReceipt],
  )

  // --- kaydı bitir ---
  const finish = useCallback(async () => {
    const sealer = sealerRef.current
    if (!sealer) return
    setPhase('closing')
    try {
      await processing.current
      await sealer.drain()

      // Düşen mühür varsa bir kez daha dene (kontrat sıra şartı koşmaz).
      for (const i of [...failedRef.current]) {
        try {
          const res = await sealer.seal(i, hashesRef.current[i], sizesRef.current[i], chBlocksRef.current[i] ?? 0n)
          failedRef.current.delete(i)
          setRows((r) =>
            r.map((x) => (x.index === i ? { ...x, status: 'sealed', latencyMs: res.latencyMs, blockNumber: res.blockNumber, txHash: res.txHash } : x)),
          )
        } catch {
          /* raporda kırmızı kalır */
        }
      }

      const count = hashesRef.current.length
      const root = await rootOf(hashesRef.current)
      const closed = await sealer.close(count, root)
      setCloseInfo(closed)

      const { kind: k, assetLabel: label } = formRef.current
      const mime = mimeRef.current.split(';')[0]
      const ext = mime.includes('mp4') ? 'mp4' : 'webm'
      const plate = normalizeAsset(label)
      const file = new File(blobsRef.current, `muhur-${k}-${plate || 'kayit'}-${sealer.sid.slice(2, 8)}.${ext}`, { type: mime })
      recordedFiles.set(sealer.sid, file)
      saveRecent({ sid: sealer.sid, kind: k, asset: plate, at: Date.now() })
      setDone({ sid: sealer.sid, url: URL.createObjectURL(file), file, root, assetQuery: plate ? `a=${plate}` : '' })
      if (videoRef.current) videoRef.current.srcObject = null
      setPhase('done')
      streamRef.current?.getTracks().forEach((t) => t.stop())
      refreshBalance()
    } catch (e) {
      setError(`Kayıt kapatılamadı: ${e instanceof Error ? e.message : String(e)}`)
      setPhase('error')
    }
  }, [refreshBalance])

  const stop = useCallback(() => {
    if (stopTimer.current) {
      clearInterval(stopTimer.current)
      stopTimer.current = null
    }
    const rec = recorderRef.current
    if (rec && rec.state !== 'inactive') rec.stop()
  }, [])

  // --- kaydı başlat ---
  const start = useCallback(async () => {
    const stream = streamRef.current
    if (!stream || !REGISTRY) return
    setError(null)
    setRows([])
    blobsRef.current = []
    hashesRef.current = []
    sizesRef.current = []
    chBlocksRef.current = []
    nextIndex.current = 0
    challengeRef.current = null
    receiptBlockRef.current = null
    failedRef.current = new Set()
    processing.current = Promise.resolve()

    const sealer = new Sealer(burner, newSessionId())
    sealerRef.current = sealer
    setPhase('opening')
    try {
      const opened = await sealer.open(mimeRef.current.split(';')[0], kindNum(kind), assetRefOf(assetLabel), pairSid ?? zeroHash)
      setOpenInfo(opened)
      receiptBlockRef.current = null
      noteReceipt(opened)
    } catch (e) {
      setError(`Kayıt açılamadı: ${e instanceof Error ? e.message : String(e)}`)
      setPhase('ready')
      return
    }

    rotateChallenge(0)
    const rec = new MediaRecorder(stream, { mimeType: mimeRef.current, videoBitsPerSecond: 1_500_000 })
    recorderRef.current = rec
    rec.ondataavailable = (ev) => {
      processing.current = processing.current.then(() => handleChunk(ev.data)).catch(() => {})
    }
    rec.onstop = () => {
      finish()
    }
    rec.start(1000)
    startedAt.current = performance.now()
    setElapsed(0)
    setPhase('recording')
    stopTimer.current = window.setInterval(() => {
      const s = (performance.now() - startedAt.current) / 1000
      setElapsed(s)
      if (s >= MAX_SECONDS) stop()
    }, 200)
  }, [burner, kind, assetLabel, pairSid, finish, handleChunk, noteReceipt, rotateChallenge, stop])

  // --- istatistikler ---
  const sealed = rows.filter((r) => r.status === 'sealed')
  const latencies = sealed.map((r) => r.latencyMs ?? 0)
  const avgLatency = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null
  const lastLatency = sealed.length ? (sealed[sealed.length - 1].latencyMs ?? null) : null
  const failedCount = rows.filter((r) => r.status === 'failed').length
  const editable = phase === 'setup' || phase === 'ready'
  const filming = phase === 'recording' || phase === 'closing'
  const shot = Math.min(SHOTS.length - 1, Math.floor(elapsed / SECONDS_PER_SHOT))
  const canShare = done && typeof navigator.canShare === 'function' && navigator.canShare({ files: [done.file] })

  if (!REGISTRY) {
    return (
      <section className="sheet">
        <h2>Kontrat adresi tanımlı değil</h2>
        <p className="muted">
          <code>VITE_REGISTRY_ADDRESS</code> ortam değişkenine MuhurRegistry adresini girin (bkz. <code>contracts/README.md</code>).
        </p>
      </section>
    )
  }

  return (
    <div className="record">
      <div className="record-main">
        <div className={`camera ${phase === 'recording' ? 'live' : ''}`}>
          {phase === 'done' && done ? (
            <PlaybackVideo key="playback" src={done.url} />
          ) : (
            <video key="live" ref={videoRef} muted playsInline className="camera-video" />
          )}

          {phase === 'setup' && (
            <div className="camera-overlay">
              <button className="btn primary big" onClick={startCamera}>
                Kamerayı aç
              </button>
            </div>
          )}

          {(phase === 'recording' || phase === 'closing') && challenge && (
            <div className="challenge" aria-live="polite">
              <div className="challenge-label">Kâğıda yazıp kadraja tutun, sesli okuyun</div>
              <div className="challenge-code">{spaced(challenge.code)}</div>
              <div className="challenge-meta">
                Monad bloğu {challenge.block.toLocaleString('tr-TR')}, {CHALLENGE_EVERY} saniyede bir yenilenir
              </div>
            </div>
          )}

          {phase === 'recording' && (
            <div className="shot-now" aria-live="polite">
              Şimdi: <strong>{SHOTS[shot].label}</strong>
            </div>
          )}

          {phase === 'recording' && (
            <div className="rec-badge">
              <span className="dot" /> Kayıt {Math.floor(elapsed)} / {MAX_SECONDS} sn
            </div>
          )}
        </div>

        {phase !== 'done' && (
          <form className="sheet form" onSubmit={(e) => e.preventDefault()}>
            <div className="form-row">
              <span className="form-label">Kayıt türü</span>
              <div className="seg" role="radiogroup" aria-label="Kayıt türü">
                {(['teslim', 'iade'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    className={kind === k ? 'on' : ''}
                    disabled={!editable}
                    onClick={() => setKind(k)}
                  >
                    {k === 'teslim' ? 'Teslim' : 'İade'}
                  </button>
                ))}
              </div>
            </div>
            <label className="form-row">
              <span className="form-label">Plaka ya da seri no</span>
              <input
                className="input plate-input"
                value={assetLabel}
                onChange={(e) => setAssetLabel(e.target.value)}
                placeholder="34 ABC 123"
                autoCapitalize="characters"
                disabled={!editable}
              />
            </label>
            {kind === 'iade' && (
              <div className="form-row">
                <span className="form-label">Teslim kaydı</span>
                <div className="form-field">
                  {recentHandovers.length > 0 && (
                    <select
                      className="input"
                      value={pairSid ?? ''}
                      disabled={!editable}
                      onChange={(e) => {
                        setPairInput(e.target.value)
                        const r = recentHandovers.find((x) => x.sid === e.target.value)
                        if (r && !assetLabel) setAssetLabel(r.asset)
                      }}
                    >
                      <option value="">Bu cihazdaki teslim kayıtları</option>
                      {recentHandovers.map((r) => (
                        <option key={r.sid} value={r.sid}>
                          {r.asset || 'Plakasız'}, {new Date(r.at).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    className="input"
                    value={pairInput}
                    onChange={(e) => setPairInput(e.target.value)}
                    placeholder="ya da teslim kaydının linkini yapıştırın"
                    disabled={!editable}
                  />
                </div>
              </div>
            )}
            {assetOk && (
              <div className="form-row">
                <span className="form-label">Zincirdeki karşılığı</span>
                <div className="form-field">
                  <Plate label={assetLabel} />
                  <span className="muted small">Plakanın kendisi değil, özeti zincire yazılır: {short(assetRefOf(assetLabel), 4)}</span>
                </div>
              </div>
            )}
            {pairMsg && kind === 'iade' && <p className={pairSid && pairInfo !== undefined ? 'form-error' : 'form-note'}>{pairMsg}</p>}
            {kind === 'iade' && pairSid && !pairMsg && <p className="form-ok">Teslim kaydı uygun. Kontrat bu iadeyi ona bağlayacak.</p>}

            <div className="form-block">
              <span className="form-label">Çekim sırası: her nokta {SECONDS_PER_SHOT.toLocaleString('tr-TR')} saniye, aracın etrafında saat yönünde</span>
              <CarDiagram active={filming ? shot : null} done={filming ? shot : 0} />
            </div>
            <p className="form-note">
              Kayıt sırasında ekranda 4 haneli bir kod belirir. Kodu kâğıda yazıp kadraja tutun ve sesli okuyun. Kod son Monad bloğundan
              türetilir; önceden çekilmiş bir görüntüde olamaz.
            </p>
          </form>
        )}

        <div className="controls">
          {phase === 'ready' && (
            <button className="btn primary big" onClick={start} disabled={!hasFunds || !formOk}>
              {kind === 'teslim' ? 'Teslim kaydını başlat' : 'İade kaydını başlat'}
            </button>
          )}
          {phase === 'ready' && !formOk && !assetOk && <span className="muted small">Başlatmak için plakayı ya da seri numarasını girin.</span>}
          {phase === 'opening' && <div className="status">Kayıt Monad'da açılıyor…</div>}
          {phase === 'recording' && (
            <button className="btn danger big" onClick={stop}>
              Bitir ve mühürle
            </button>
          )}
          {phase === 'closing' && <div className="status">Son saniyeler mühürleniyor, kayıt kapatılıyor…</div>}
          {phase === 'done' && done && (
            <div className="done sheet">
              <h2>{kind === 'teslim' ? 'Teslim kaydı mühürlendi' : 'İade kaydı mühürlendi'}</h2>
              <p className="muted">
                {rows.length} saniye, {sealed.length} mühür{failedCount ? `, ${failedCount} başarısız` : ''}. Bir mührün zincire girmesi ortalama{' '}
                <strong>{avgLatency} ms</strong> sürdü.
              </p>
              <div className="done-grid">
                <div className="done-ack">
                  {live.info?.ackBy ? (
                    <div className="ack-ok">
                      <span className="stamp-mark" aria-hidden="true" />
                      <div>
                        <strong>Karşı taraf onayladı</strong>
                        <div className="small">
                          <a href={addressUrl(live.info.ackBy)} target="_blank" rel="noreferrer">
                            {short(live.info.ackBy, 4)}
                          </a>{' '}
                          bu kaydın kök özetini imzaladı.
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <h3>Karşı taraf onaylasın</h3>
                      <p className="muted small">Yanınızdaki kişi bu kodu kendi telefonuyla okutup kaydı onaylasın. Onay gelince burada görünür.</p>
                      <AckQr sid={done.sid} assetQuery={done.assetQuery} />
                    </>
                  )}
                </div>
                <div className="done-actions">
                  {canShare && (
                    <button className="btn primary" onClick={() => navigator.share({ files: [done.file], title: 'Mühür kaydı' }).catch(() => {})}>
                      Galeriye kaydet ya da paylaş
                    </button>
                  )}
                  <a className={`btn${canShare ? '' : ' primary'}`} href={done.url} download={done.file.name}>
                    Videoyu indir
                  </a>
                  <button
                    className="btn"
                    onClick={async () => {
                      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#/v/${done.sid}${done.assetQuery ? `?${done.assetQuery}` : ''}`)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 1500)
                    }}
                  >
                    {copied ? 'Kopyalandı' : 'Doğrulama linkini kopyala'}
                  </button>
                  <Link className="btn" to={`/v/${done.sid}${done.assetQuery ? `?${done.assetQuery}` : ''}`}>
                    Doğrulama sayfasını aç
                  </Link>
                  {kind === 'teslim' ? (
                    <button className="btn ghost" onClick={() => navigate(`/kaydet?tur=iade&teslim=${done.sid}${done.assetQuery ? `&${done.assetQuery}` : ''}`)}>
                      İade kaydı yap
                    </button>
                  ) : (
                    <Link className="btn ghost" to={`/karsilastir/${done.sid}${done.assetQuery ? `?${done.assetQuery}` : ''}`}>
                      Teslimle karşılaştır
                    </Link>
                  )}
                  <Link className="btn ghost" to="/kayitlarim">
                    Kayıtlarım
                  </Link>
                  <button className="btn ghost" onClick={() => navigate('/kaydet')}>
                    Yeni teslim kaydı
                  </button>
                </div>
              </div>
              <p className="hint">
                Telefonda "Galeriye kaydet ya da paylaş" menüsünden Galeri ya da Dosyalar'ı seçin; indirilen dosya da İndirilenler klasörüne gider.
                Karşı tarafa AirDrop, Bluetooth ya da dosya olarak gönderin. Mesajlaşma uygulamaları videoyu yeniden sıkıştırırsa dosya mühürle
                uyuşmaz.
              </p>
            </div>
          )}
          {error && <div className="error">{error}</div>}
        </div>

        {rows.length > 0 && (
          <div className="seconds">
            {rows.map((r) => (
              <a
                key={r.index}
                className={`sec ${r.status}`}
                href={r.txHash ? txUrl(r.txHash) : undefined}
                target="_blank"
                rel="noreferrer"
                title={`Saniye ${r.index}, ${(r.size / 1024).toFixed(0)} KB, ${r.hash}`}
              >
                <span className="sec-i">{r.index}</span>
                <span className="sec-ms">{r.status === 'sealed' ? `${r.latencyMs} ms` : r.status === 'failed' ? 'düştü' : '…'}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      <aside className="hud">
        <h3 className="hud-title">Monad, şu an</h3>
        <dl className="hud-grid">
          <div className="stat">
            <dt className="stat-k">Son blok</dt>
            <dd className="stat-v num">{block ? block.number.toLocaleString('tr-TR') : '…'}</dd>
          </div>
          <div className="stat">
            <dt className="stat-k">Blok hızı</dt>
            <dd className="stat-v num">{blocksPerSec ? `${blocksPerSec.toFixed(1)} / sn` : '…'}</dd>
          </div>
          <div className="stat">
            <dt className="stat-k">Son mühür</dt>
            <dd className="stat-v num">{lastLatency != null ? `${lastLatency} ms` : '—'}</dd>
          </div>
          <div className="stat">
            <dt className="stat-k">Ortalama</dt>
            <dd className="stat-v num">{avgLatency != null ? `${avgLatency} ms` : '—'}</dd>
          </div>
          <div className="stat">
            <dt className="stat-k">Mühürlenen</dt>
            <dd className="stat-v num">
              {sealed.length} / {rows.length}
            </dd>
          </div>
          <div className="stat">
            <dt className="stat-k">Açılış bloğu</dt>
            <dd className="stat-v num">{openInfo ? openInfo.blockNumber.toLocaleString('tr-TR') : '—'}</dd>
          </div>
        </dl>
        {closeInfo && openInfo && (
          <p className="hud-note">
            {rows.length} saniyelik video {(closeInfo.blockNumber - openInfo.blockNumber).toString()} blok içinde {sealed.length} ayrı mühür aldı. 12
            saniyelik bloklu bir zincirde aynı süreye en fazla {Math.max(1, Math.ceil(rows.length / 12))} blok sığardı.
          </p>
        )}

        <h3 className="hud-title">Bu tarayıcının cüzdanı</h3>
        <div className="wallet">
          <a className="num" href={addressUrl(burner.address)} target="_blank" rel="noreferrer">
            {short(burner.address)}
          </a>
          <div>
            Bakiye: <strong>{balance === null ? '…' : fmtMon(balance)}</strong>
          </div>
          {needed !== null && <div className="muted small">Bir kayıt için gereken: yaklaşık {fmtMon(needed)}</div>}
          {!hasFunds && balance !== null && (
            <div className="wallet-actions">
              <button className="btn small" onClick={fundViaApi}>
                Otomatik doldur
              </button>
              <button className="btn small ghost" onClick={fundViaWallet}>
                MetaMask'ten doldur
              </button>
            </div>
          )}
          {funding && <div className="muted small">{funding}</div>}
          <div className="muted small">Anahtar yalnızca testnet içindir ve bu tarayıcıda saklanır. Gaz ücretini Mühür karşılar.</div>
        </div>
      </aside>
    </div>
  )
}
