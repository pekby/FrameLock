import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LOG_RANGE, publicClient, REGISTRY, SealedEvent } from '../lib/chain'
import { useLatestBlock } from '../lib/hooks'
import { challengeCode } from '../lib/muhur'

const STEPS = [
  {
    title: 'Teslimde çekin',
    body: 'Aracın etrafında dönerek en fazla 30 saniyelik kayıt yapın. Her saniyenin özeti o saniye zincire yazılır. Ekrandaki kodu kâğıda yazıp kadraja tutarsınız.',
  },
  {
    title: 'Karşı taraf onaylar',
    body: 'Yanınızdaki kişi QR kodu kendi telefonuyla okutur ve kaydın kök özetini imzalar. Artık "bu video sonradan çekildi" denemez.',
  },
  {
    title: 'İadede karşılaştırın',
    body: 'İade kaydı yalnızca aynı plakalı, kapanmış teslim kaydına bağlanır. İki video yan yana açılır, her saniyenin zincirdeki karşılığı görünür.',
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
  'Kadraj dışında olanı göremez. Çekim sırası bu yüzden sabit: dört köşe, tavan, iç mekân, göstergeler.',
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
      <section className="hero">
        <div className="hero-text">
          <h1>Teslimde ne gördüyseniz, iadede o konuşulsun.</h1>
          <p className="lead">
            Araç ya da ekipman teslim edilirken çekilen videonun her saniyesi, çekim sürerken Monad'a mühürlenir. Karşı taraf kendi telefonundan
            onaylar. İadede iki kayıt yan yana açılır ve "bu çizik zaten vardı" tartışması kanıta dayanır.
          </p>
          <div className="cta">
            <Link className="btn primary big" to="/kaydet">
              Teslim kaydı başlat
            </Link>
            <Link className="btn big" to="/dogrula">
              Bir kaydı doğrula
            </Link>
          </div>
        </div>

        <figure className="live-code" aria-live="off">
          <figcaption>Şu an kâğıda yazılacak kod</figcaption>
          <div className="live-digits num" key={code ?? 'yok'}>
            {code ? code.split('').map((d, i) => <span key={i}>{d}</span>) : <span className="muted">····</span>}
          </div>
          <p className="live-meta">
            {error
              ? "Monad ağına ulaşılamadı."
              : block
                ? `Monad bloğu ${block.number.toLocaleString('tr-TR')}. Her yeni blokta değişir ve önceden bilinemez.`
                : 'Monad bloğu bekleniyor…'}
          </p>
          <dl className="live-stats">
            <div>
              <dt>Ölçülen blok aralığı</dt>
              <dd className="num">{msPerBlock ? `${msPerBlock} ms` : '…'}</dd>
            </div>
            <div>
              <dt>Son 100 blokta mühürlenen saniye</dt>
              <dd className="num">{REGISTRY ? (recentSeals ?? '…') : '—'}</dd>
            </div>
          </dl>
        </figure>
      </section>

      <section className="section">
        <h2>Nasıl işler</h2>
        <ol className="steps">
          {STEPS.map((s) => (
            <li key={s.title} className="step">
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section two-col">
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
