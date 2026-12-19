import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArtAck, ArtCompare, ArtShoot } from '../components/Art'
import { ParkingScene, RoadStrip } from '../components/Cars'
import { LOG_RANGE, publicClient, REGISTRY, SealedEvent } from '../lib/chain'
import { useLatestBlock } from '../lib/hooks'
import { challengeCode } from '../lib/muhur'

const STEPS = [
  {
    title: 'Teslimde çekin',
    body: 'Aracın etrafında saat yönünde dönün: ön, sağ yan, arka, sol yan, iç mekân, gösterge. Her saniyenin özeti o saniye zincire yazılır; ekrandaki kodu kâğıda yazıp kadraja tutarsınız.',
    art: ArtShoot,
    tone: 'coral',
  },
  {
    title: 'Karşı taraf onaylar',
    body: 'Ofis çalışanı ya da kiracı, QR kodu kendi telefonuyla okutup kaydı imzalar. Artık "bu video sonradan çekildi" denemez.',
    art: ArtAck,
    tone: 'teal',
  },
  {
    title: 'İadede karşılaştırın',
    body: 'İade kaydı yalnızca aynı plakalı, kapanmış teslim kaydına bağlanır. İki video yan yana açılır; çizik teslimde var mıydı, saniyesiyle görünür.',
    art: ArtCompare,
    tone: 'sun',
  },
]

const WHY = [
  {
    title: 'Kanıt penceresi dar',
    body: 'Kodun göründüğü saniye, kod bloğu ile mühür bloğu arasında çekilmiş olmalı. 300 ms blok ve 600 ms kesinlikle bu aralık insanın tepki süresine iner. 12 saniyelik bloklarda sahteciliğe saniyeler kalır.',
  },
  {
    title: 'Saati kimse tutmaz',
    body: "Çoğu L2'de işlemleri tek bir operatör sıralar. Delilin değeri, zamanı kimsenin kontrol etmemesinde. Monad bu hızı merkezi bir sıralayıcı olmadan, konsensüsle verir.",
  },
  {
    title: 'Aynı anda binlerce teslim',
    body: 'Kontratta ortak sayaç yok; her kayıt yalnızca kendi alanına yazar. Sabah dokuzda bütün filonun teslimi aynı anda mühürlense de işlemler birbirini beklemez.',
  },
]

const LIMITS = [
  'Kadraj dışında olanı göremez. Çekim sırası bu yüzden sabit: ön, sağ yan, arka, sol yan, iç mekân, gösterge; her nokta 7,5 saniye.',
  'Hasarın kimden olduğuna karar vermez. Taraflara, eksperlere ve hakem heyetine tartışmasız bir başlangıç kaydı verir.',
  'Tarayıcı, kameranın gerçek olduğunu donanım düzeyinde kanıtlayamaz. Kâğıda yazılan kod önceden çekilmiş görüntüyü dışarıda bırakır; cihaz doğrulamalı uygulama ve C2PA sonraki adım.',
]

export default function Home() {
  const { block, blocksPerSec, error } = useLatestBlock(true)
  const [recentSeals, setRecentSeals] = useState<number | null>(null)

  // Son 100 blokta mühürlenen saniye sayısı.
  useEffect(() => {
    if (!REGISTRY || !block) return
    let cancelled = false
    publicClient
      .getLogs({ address: REGISTRY, event: SealedEvent, fromBlock: block.number - LOG_RANGE + 1n, toBlock: block.number })
      .then((logs) => !cancelled && setRecentSeals(logs.length))
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // Her 10 blokta bir güncelle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block ? block.number / 10n : 0n])

  const msPerBlock = blocksPerSec ? Math.round(1000 / blocksPerSec) : null
  const code = block ? challengeCode(block.hash) : null

  return (
    <div className="home">
      <section className="hero-band">
        <div className="hero">
          <div className="hero-text">
            <h1>
              <span className="hl-cream">Teslimde ne gördüyseniz,</span> <span className="hl-gold">iadede o konuşulsun.</span>
            </h1>
            <p className="lead">
              Kiralık aracı teslim alırken etrafında dönerek çektiğiniz video, çekim sürerken saniye saniye Monad'a mühürlenir. Karşı taraf kendi
              telefonundan onaylar. İadede iki kayıt yan yana açılır ve "bu çizik zaten vardı" tartışması kanıta dayanır.
            </p>
            <div className="cta">
              <Link className="btn sun big" to="/kaydet">
                <svg className="btn-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
                  <path d="M15.5 10.5 L21.5 7 V17 L15.5 13.5" />
                </svg>
                Teslim kaydı başlat
              </Link>
              <Link className="btn on-dark big" to="/dogrula">
                <svg className="btn-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8 12.2 L11 15 L16.2 9.5" />
                </svg>
                Bir kaydı doğrula
              </Link>
            </div>
          </div>

          <div className="hero-visual">
            <ParkingScene />
            <figure className="live-code" aria-live="off">
              <figcaption>Şu an kâğıda yazılacak kod</figcaption>
              <div className="live-digits num" key={code ?? 'yok'}>
                {code ? code.split('').map((d, i) => <span key={i}>{d}</span>) : <span className="muted">····</span>}
              </div>
              <p className="live-meta">
                {error
                  ? 'Monad ağına ulaşılamadı.'
                  : block
                    ? `Monad bloğu ${block.number.toLocaleString('tr-TR')}. Her yeni blokta değişir${msPerBlock ? `, şu an ${msPerBlock} ms'de bir` : ''}.`
                    : 'Monad bloğu bekleniyor…'}
              </p>
              {REGISTRY && recentSeals !== null && <p className="live-meta">Son 100 blokta {recentSeals} saniye mühürlendi.</p>}
            </figure>
          </div>
        </div>
      </section>
      <RoadStrip />

      <section className="section">
        <h2>Nasıl işler</h2>
        <ol className="steps">
          {STEPS.map((s) => (
            <li key={s.title} className="step">
              <div className={`step-art ${s.tone}`}>
                <s.art />
              </div>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section two-col tint">
        <div>
          <h2>Neden Monad</h2>
          <p className="muted">Tek bir kaydın saniyede bir işlemi her zinciri taşır. Fark, kanıtın ne kadar dar bir zamana sıkıştığında ve o zamanı kimin tuttuğunda.</p>
        </div>
        <dl className="why">
          {WHY.map((w) => (
            <div key={w.title}>
              <dt>{w.title}</dt>
              <dd>{w.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="section two-col">
        <div>
          <h2>Neyi kanıtlamaz</h2>
          <p className="muted">Sınırları baştan söylüyoruz.</p>
        </div>
        <ul className="limits">
          {LIMITS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
