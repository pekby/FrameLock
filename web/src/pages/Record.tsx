import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Hex } from 'viem'
import { addressUrl, publicClient, REGISTRY, short, txUrl } from '../lib/chain'
import { useLatestBlock } from '../lib/hooks'
import { challengeCode, newSessionId, rootOf, sha256, spaced } from '../lib/muhur'
import { Sealer, type SealResult } from '../lib/sealer'
import { fmtMon, fundFromInjected, getBalance, getBurner, requestFunding } from '../lib/wallet'

const MAX_SECONDS = 30
const CHALLENGE_EVERY = 5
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

function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}

export default function Record() {
  const burner = useMemo(() => getBurner(), [])
  const { block, blockRef, blocksPerSec } = useLatestBlock(true)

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
  const [result, setResult] = useState<{ url: string; link: string; fileName: string; root: Hex } | null>(null)
  const [copied, setCopied] = useState(false)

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
  /** Makbuzlardan öğrenilen en taze blok (yoklamadan genelde daha yeni). */
  const receiptBlockRef = useRef<{ number: bigint; hash: Hex } | null>(null)

  // --- bakiye ---
  const refreshBalance = useCallback(async () => {
    try {
      const [b, fees] = await Promise.all([getBalance(burner.address), publicClient.estimateFeesPerGas()])
      setBalance(b)
      setNeeded(Sealer.estimateCost(MAX_SECONDS, 60_000n, fees.maxFeePerGas))
      return b
    } catch (e) {
      setError(`Monad RPC'ye ulaşılamadı: ${e instanceof Error ? e.message : String(e)}`)
      return null
    }
  }, [burner.address])

  const fundViaApi = useCallback(async () => {
    setFunding('Testnet MON isteniyor…')
    try {
      const r = await requestFunding(burner.address)
      setFunding(r.funded ? 'Cüzdan dolduruldu.' : r.message ?? 'Bakiye zaten yeterli.')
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
      setError('Bu tarayıcı kamera erişimini desteklemiyor. Sayfa HTTPS üzerinden açılmalı.')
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
  const handleChunk = useCallback(async (blob: Blob) => {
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
            x.index === index
              ? { ...x, status: 'sealed', latencyMs: res.latencyMs, blockNumber: res.blockNumber, txHash: res.txHash }
              : x,
          ),
        )
      })
      .catch(() => {
        failedRef.current.add(index)
        setRows((r) => r.map((x) => (x.index === index ? { ...x, status: 'failed' } : x)))
      })
  }, [rotateChallenge, noteReceipt])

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
            r.map((x) =>
              x.index === i ? { ...x, status: 'sealed', latencyMs: res.latencyMs, blockNumber: res.blockNumber, txHash: res.txHash } : x,
            ),
          )
        } catch {
          /* raporda kırmızı kalır */
        }
      }

      const count = hashesRef.current.length
      const root = await rootOf(hashesRef.current)
      const closed = await sealer.close(count, root)
      setCloseInfo(closed)

      const mime = mimeRef.current.split(';')[0]
      const ext = mime.includes('mp4') ? 'mp4' : 'webm'
      const blob = new Blob(blobsRef.current, { type: mime })
      const url = URL.createObjectURL(blob)
      const base = `${location.origin}${location.pathname}`
      const link = `${base}#/v/${sealer.sid}?from=${sealer.openBlock}&to=${closed.blockNumber}`
      setResult({ url, link, fileName: `muhur-${sealer.sid.slice(2, 10)}.${ext}`, root })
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
      const opened = await sealer.open(mimeRef.current.split(';')[0])
      setOpenInfo(opened)
      receiptBlockRef.current = null
      noteReceipt(opened)
    } catch (e) {
      setError(`Oturum açılamadı: ${e instanceof Error ? e.message : String(e)}`)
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
  }, [burner, finish, handleChunk, noteReceipt, rotateChallenge, stop])

  // --- istatistikler ---
  const sealed = rows.filter((r) => r.status === 'sealed')
  const latencies = sealed.map((r) => r.latencyMs ?? 0)
  const avgLatency = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null
  const lastLatency = sealed.length ? sealed[sealed.length - 1].latencyMs ?? null : null
  const failedCount = rows.filter((r) => r.status === 'failed').length

  if (!REGISTRY) {
    return (
      <section className="panel">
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
          {phase === 'done' && result ? (
            <video src={result.url} controls playsInline className="camera-video" />
          ) : (
            <video ref={videoRef} muted playsInline className="camera-video" />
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
              <div className="challenge-label">Bu kodu sesli okuyun</div>
              <div className="challenge-code">{spaced(challenge.code)}</div>
              <div className="challenge-meta">Monad bloğu #{challenge.block.toString()} · {CHALLENGE_EVERY} sn'de bir yenilenir</div>
            </div>
          )}

          {phase === 'recording' && (
            <div className="rec-badge">
              <span className="dot" /> KAYIT {Math.floor(elapsed)} / {MAX_SECONDS} sn
            </div>
          )}
        </div>

        <div className="controls">
          {phase === 'ready' && (
            <button className="btn primary big" onClick={start} disabled={!hasFunds}>
              Kaydı başlat
            </button>
          )}
          {phase === 'opening' && <div className="status">Oturum Monad'da açılıyor…</div>}
          {phase === 'recording' && (
            <button className="btn danger big" onClick={stop}>
              Bitir ve mühürle
            </button>
          )}
          {phase === 'closing' && <div className="status">Son saniyeler mühürleniyor, oturum kapatılıyor…</div>}
          {phase === 'done' && result && (
            <div className="done">
              <h2>Video mühürlendi</h2>
              <p className="muted">
                {rows.length} saniye, {sealed.length} mühür{failedCount ? `, ${failedCount} başarısız` : ''}. Ortalama onay süresi{' '}
                <strong>{avgLatency} ms</strong>.
              </p>
              <div className="done-actions">
                <a className="btn primary" href={result.url} download={result.fileName}>
                  Videoyu indir
                </a>
                <button
                  className="btn"
                  onClick={async () => {
                    await navigator.clipboard.writeText(result.link)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 1500)
                  }}
                >
                  {copied ? 'Kopyalandı' : 'Doğrulama linkini kopyala'}
                </button>
                <Link className="btn" to={result.link.split('#')[1]}>
                  Doğrulama sayfası
                </Link>
                <button className="btn ghost" onClick={() => location.reload()}>
                  Yeni kayıt
                </button>
              </div>
              <p className="hint">
                Karşı tarafa hem <strong>indirdiğiniz dosyayı</strong> hem de <strong>doğrulama linkini</strong> gönderin. Dosyayı
                WhatsApp vb. üzerinden gönderirseniz yeniden sıkıştırılabilir ve mühürle uyuşmaz.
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
                title={`Saniye ${r.index} · ${(r.size / 1024).toFixed(0)} KB · ${r.hash}`}
              >
                <span className="sec-i">{r.index}</span>
                <span className="sec-ms">{r.status === 'sealed' ? `${r.latencyMs}ms` : r.status === 'failed' ? '×' : '…'}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      <aside className="hud">
        <div className="hud-title">Monad canlı</div>
        <div className="hud-grid">
          <div className="stat">
            <div className="stat-k">Son blok</div>
            <div className="stat-v mono">{block ? `#${block.number.toLocaleString('tr-TR')}` : '…'}</div>
          </div>
          <div className="stat">
            <div className="stat-k">Blok hızı</div>
            <div className="stat-v">{blocksPerSec ? `${blocksPerSec.toFixed(1)} / sn` : '…'}</div>
          </div>
          <div className="stat">
            <div className="stat-k">Son mühür</div>
            <div className="stat-v">{lastLatency != null ? `${lastLatency} ms` : '—'}</div>
          </div>
          <div className="stat">
            <div className="stat-k">Ortalama</div>
            <div className="stat-v">{avgLatency != null ? `${avgLatency} ms` : '—'}</div>
          </div>
          <div className="stat">
            <div className="stat-k">Mühürlenen</div>
            <div className="stat-v">
              {sealed.length} / {rows.length}
            </div>
          </div>
          <div className="stat">
            <div className="stat-k">Oturum</div>
            <div className="stat-v mono">{openInfo ? `#${openInfo.blockNumber.toString()}` : '—'}</div>
          </div>
        </div>
        {closeInfo && openInfo && (
          <p className="hud-note">
            {rows.length} saniyelik video, {(closeInfo.blockNumber - openInfo.blockNumber).toString()} blok içinde {sealed.length} ayrı
            mühür aldı. 12 saniyelik bloklu bir zincirde aynı süreye en fazla {Math.max(1, Math.ceil(rows.length / 12))} blok sığardı.
          </p>
        )}

        <div className="hud-title">Tarayıcı cüzdanı</div>
        <div className="wallet">
          <a className="mono" href={addressUrl(burner.address)} target="_blank" rel="noreferrer">
            {short(burner.address)}
          </a>
          <div>
            Bakiye: <strong>{balance === null ? '…' : fmtMon(balance)}</strong>
          </div>
          {needed !== null && <div className="muted small">Bir kayıt için gereken: ~{fmtMon(needed)}</div>}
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
          <div className="muted small">Bu anahtar yalnızca testnet içindir ve bu tarayıcıda saklanır.</div>
        </div>
      </aside>
    </div>
  )
}
