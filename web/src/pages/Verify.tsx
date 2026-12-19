import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { isHex, parseEventLogs, type Address, type Hex, type Log } from 'viem'
import { addressUrl, blockUrl, ClosedEvent, LOG_RANGE, OpenedEvent, publicClient, REGISTRY, SealedEvent, short } from '../lib/chain'
import { challengeCode, challengeWindows, spaced, verifyBytes, type ChallengeWindow, type SealRecord, type VerifyResult } from '../lib/muhur'
import { registryAbi } from '../lib/registryAbi'

interface SessionData {
  owner: Address
  mimeType: string
  openBlock: bigint
  seals: SealRecord[]
  closed: { count: number; rootHash: Hex; blockNumber: bigint } | null
}

interface WindowWithCode extends ChallengeWindow {
  code: string | null
}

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

async function fetchSession(sid: Hex, from: bigint, to: bigint, onProgress: (p: number) => void): Promise<SessionData> {
  if (!REGISTRY) throw new Error('Kontrat adresi tanımlı değil.')
  const logs: Log[] = []
  const total = to - from + 1n
  let range = LOG_RANGE
  for (let start = from; start <= to; ) {
    const end = start + range - 1n > to ? to : start + range - 1n
    try {
      const part = await publicClient.getLogs({
        address: REGISTRY,
        events: [OpenedEvent, SealedEvent, ClosedEvent],
        fromBlock: start,
        toBlock: end,
      })
      logs.push(...part)
      onProgress(Number(end - from + 1n) / Number(total))
      start = end + 1n
    } catch (e) {
      // Sağlayıcı blok aralığını daha dar tutuyorsa aralığı yarıya indir.
      const msg = String((e as Error)?.message ?? e).toLowerCase()
      if (range > 10n && (msg.includes('range') || msg.includes('limit') || msg.includes('too many'))) {
        range = range / 2n
        continue
      }
      throw e
    }
  }
  const parsed = parseEventLogs({ abi: registryAbi, logs }).filter((l) => (l.args as { sid?: Hex }).sid === sid)
  const opened = parsed.find((l) => l.eventName === 'Opened')
  if (!opened || opened.eventName !== 'Opened') throw new Error('Bu linkteki blok aralığında oturum bulunamadı.')
  const seals: SealRecord[] = []
  let closed: SessionData['closed'] = null
  for (const l of parsed) {
    if (l.eventName === 'Sealed' && l.args.sid === sid) {
      seals.push({
        index: Number(l.args.index),
        chunkHash: l.args.chunkHash,
        size: Number(l.args.size),
        challengeBlock: l.args.challengeBlock,
        blockNumber: l.blockNumber,
        logIndex: l.logIndex,
      })
    } else if (l.eventName === 'Closed' && l.args.sid === sid && !closed) {
      closed = { count: Number(l.args.count), rootHash: l.args.rootHash, blockNumber: l.blockNumber }
    }
  }
  return { owner: opened.args.owner, mimeType: opened.args.mimeType, openBlock: opened.blockNumber, seals, closed }
}

export default function Verify() {
  const { sid: sidParam } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const sid = sidParam && isHex(sidParam) && sidParam.length === 66 ? (sidParam as Hex) : null
  const from = search.get('from')
  const to = search.get('to')

  const [session, setSession] = useState<SessionData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [windows, setWindows] = useState<WindowWithCode[]>([])
  const [result, setResult] = useState<VerifyResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [linkInput, setLinkInput] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!sid || !from || !to) return
    let cancelled = false
    setSession(null)
    setLoadError(null)
    fetchSession(sid, BigInt(from), BigInt(to) + 2n, (p) => !cancelled && setProgress(p))
      .then(async (s) => {
        if (cancelled) return
        setSession(s)
        const ws = challengeWindows(s.seals)
        const withCodes = await Promise.all(
          ws.map(async (w) => {
            try {
              const b = await publicClient.getBlock({ blockNumber: w.challengeBlock })
              return { ...w, code: b.hash ? challengeCode(b.hash) : null }
            } catch {
              return { ...w, code: null }
            }
          }),
        )
        if (!cancelled) setWindows(withCodes)
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
    }
  }, [sid, from, to])

  const checkFile = useCallback(
    async (file: File) => {
      if (!session) return
      setChecking(true)
      setResult(null)
      if (fileUrl) URL.revokeObjectURL(fileUrl)
      setFileUrl(URL.createObjectURL(file))
      setFileName(file.name)
      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const r = await verifyBytes(bytes, session.seals, session.closed?.rootHash ?? null, session.closed?.count ?? null)
        setResult(r)
      } finally {
        setChecking(false)
      }
    },
    [session, fileUrl],
  )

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

  if (!sid || !from || !to) {
    return (
      <section className="panel narrow">
        <h2>Bir videoyu doğrula</h2>
        <p className="muted">Mühür ile kaydedilen videonun doğrulama linkini yapıştırın.</p>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            const hashPart = linkInput.includes('#') ? linkInput.split('#')[1] : linkInput
            if (hashPart.startsWith('/v/')) navigate(hashPart)
          }}
        >
          <input
            className="input"
            placeholder="https://…/#/v/0x…?from=…&to=…"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
          />
          <button className="btn primary" type="submit">
            Aç
          </button>
        </form>
        {sidParam && <div className="error">Link eksik ya da hatalı.</div>}
      </section>
    )
  }

  const verdict = result ? VERDICT_TEXT[result.verdict] : null
  const seals = session ? [...session.seals].sort((a, b) => a.index - b.index) : []

  return (
    <div className="verify">
      <section className="panel">
        <div className="verify-head">
          <div>
            <div className="eyebrow">Mühür oturumu</div>
            <h2 className="mono break">{short(sid, 10)}</h2>
          </div>
          {session && (
            <div className="chips">
              <span className="chip">{seals.length} saniye</span>
              <span className="chip">{session.mimeType}</span>
              <span className={`chip ${session.closed ? 'ok' : 'warn'}`}>{session.closed ? 'Kapatıldı' : 'Kapatılmamış'}</span>
            </div>
          )}
        </div>

        {!session && !loadError && <div className="status">Zincirden okunuyor… %{Math.round(progress * 100)}</div>}
        {loadError && <div className="error">{loadError}</div>}

        {session && (
          <dl className="facts">
            <div>
              <dt>Kaydeden</dt>
              <dd>
                <a className="mono" href={addressUrl(session.owner)} target="_blank" rel="noreferrer">
                  {short(session.owner)}
                </a>
              </dd>
            </div>
            <div>
              <dt>Açılış bloğu</dt>
              <dd>
                <a className="mono" href={blockUrl(session.openBlock)} target="_blank" rel="noreferrer">
                  #{session.openBlock.toString()}
                </a>
              </dd>
            </div>
            <div>
              <dt>Kapanış bloğu</dt>
              <dd className="mono">{session.closed ? `#${session.closed.blockNumber.toString()}` : '—'}</dd>
            </div>
            <div>
              <dt>Süre (blok)</dt>
              <dd>{session.closed ? `${(session.closed.blockNumber - session.openBlock).toString()} blok` : '—'}</dd>
            </div>
          </dl>
        )}
      </section>

      {session && (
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
              if (f) checkFile(f)
            }}
          >
            <input
              type="file"
              accept="video/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) checkFile(f)
              }}
            />
            <strong>{fileName ?? 'Video dosyasını buraya bırakın ya da seçin'}</strong>
            <span className="muted small">Dosya hiçbir yere yüklenmez; özet bu tarayıcıda hesaplanır.</span>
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

          {fileUrl && <video ref={videoRef} src={fileUrl} controls playsInline className="verify-video" />}
        </section>
      )}

      {session && (
        <section className="panel">
          <h3>Saniye saniye zincir kaydı</h3>
          <p className="muted small">Her kare bir saniye. Kareye tıklayınca videoda o saniyeye gidilir.</p>
          <div className="seconds">
            {seals.map((s) => {
              const st = statusOf.get(s.index)
              return (
                <button
                  key={`${s.index}-${s.logIndex}`}
                  className={`sec ${st ?? 'sealed'}`}
                  onClick={() => seek(s.index)}
                  title={`Saniye ${s.index} · blok #${s.blockNumber} · ${s.chunkHash}`}
                >
                  <span className="sec-i">{s.index}</span>
                  <span className="sec-ms">#{(s.blockNumber % 10_000n).toString()}</span>
                </button>
              )
            })}
          </div>
          <div className="legend small muted">
            <span className="lg sealed" /> zincirde · <span className="lg ok" /> dosyayla eşleşiyor · <span className="lg mismatch" /> değiştirilmiş ·{' '}
            <span className="lg missing" /> eksik
          </div>
        </section>
      )}

      {session && windows.length > 0 && (
        <section className="panel">
          <h3>Canlılık kodları</h3>
          <p className="muted small">
            Kayıt sırasında ekranda son Monad bloğundan türetilen bir kod gösterildi ve sesli okunması istendi. Kod, blok üretilmeden önce
            bilinemez. Videoda doğru kodu duyuyorsanız o saniyeler <strong>kod bloğu ile mühür bloğu arasında</strong> çekilmiştir.
          </p>
          <div className="windows">
            {windows.map((w) => (
              <button key={w.challengeBlock.toString()} className="window" onClick={() => seek(w.fromIndex)}>
                <div className="window-code">{w.code ? spaced(w.code) : '????'}</div>
                <div className="window-meta">
                  <div>
                    Saniye {w.fromIndex}–{w.toIndex}
                  </div>
                  <div className="muted small">
                    Kod bloğu #{w.challengeBlock.toString()} → ilk mühür #{w.firstSealBlock.toString()}
                  </div>
                  <div className="small">
                    Dar pencere: <strong>{w.firstWindowBlocks.toString()} blok</strong>
                    <span className="muted"> · tüm aralık {w.windowBlocks.toString()} blok</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <p className="muted small center">
        <Link to="/kaydet">Kendi videonu mühürle →</Link>
      </p>
    </div>
  )
}
