import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LOG_RANGE, publicClient, REGISTRY, SealedEvent } from '../lib/chain'
import { useLatestBlock } from '../lib/hooks'

export default function Home() {
  const { block, blocksPerSec, error } = useLatestBlock(true)
  const [recentSeals, setRecentSeals] = useState<number | null>(null)

  // Son 100 blokta (≈30-40 sn) mühürlenen saniye sayısı.
  useEffect(() => {
    if (!REGISTRY || !block) return
    let cancelled = false
    const id = setTimeout(async () => {
      try {
        const logs = await publicClient.getLogs({
          address: REGISTRY!,
          event: SealedEvent,
          fromBlock: block.number - LOG_RANGE + 1n,
          toBlock: block.number,
        })
        if (!cancelled) setRecentSeals(logs.length)
      } catch {
        /* sayaç isteğe bağlı */
      }
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(id)
    }
    // Her 10 blokta bir güncelle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block ? block.number / 10n : 0n])

  const msPerBlock = blocksPerSec ? Math.round(1000 / blocksPerSec) : null

  return (
    <div className="home">
      <section className="hero">
        <div className="eyebrow">Monad üzerinde canlı video kanıtı</div>
        <h1>
          Videonuz çekilirken
          <br />
          <span className="accent">her saniyesi mühürlenir.</span>
        </h1>
        <p className="lead">
          Araç teslimi, kargo kutusu açılışı, ev çıkışı, hasar kaydı… "Bu video eski", "kesilmiş", "oynanmış" kavgası bitti. Mühür, videonun
          her saniyesinin parmak izini çekim sürerken Monad'a yazar. Tek bir linkle kim olursa olsun doğrular.
        </p>
        <div className="cta">
          <Link className="btn primary big" to="/kaydet">
            Video mühürle
          </Link>
          <Link className="btn big" to="/dogrula">
            Video doğrula
          </Link>
        </div>
      </section>

      <section className="live-strip">
        <div className="live-item">
          <div className="stat-k">Monad testnet · son blok</div>
          <div className="stat-v mono big">{block ? `#${block.number.toLocaleString('tr-TR')}` : error ? 'bağlantı yok' : '…'}</div>
        </div>
        <div className="live-item">
          <div className="stat-k">Ölçülen blok süresi</div>
          <div className="stat-v big">{msPerBlock ? `${msPerBlock} ms` : '…'}</div>
        </div>
        <div className="live-item">
          <div className="stat-k">Son 100 blokta mühürlenen saniye</div>
          <div className="stat-v big">{recentSeals ?? '—'}</div>
        </div>
      </section>

      <section className="steps">
        <div className="step">
          <div className="step-n">1</div>
          <h3>Çek</h3>
          <p>Tarayıcıdan kamerayı açın, kaydı başlatın. Uygulama kurmak ya da cüzdan bağlamak gerekmez.</p>
        </div>
        <div className="step">
          <div className="step-n">2</div>
          <h3>Her saniye mühürlenir</h3>
          <p>
            Video 1 saniyelik parçalara bölünür. Her parçanın SHA-256 özeti tarayıcıda hesaplanır ve anında bir Monad işlemiyle zincire yazılır.
            Video cihazınızdan çıkmaz.
          </p>
        </div>
        <div className="step">
          <div className="step-n">3</div>
          <h3>Kodu sesli okuyun</h3>
          <p>
            Ekranda son Monad bloğundan türetilen 4 haneli bir kod belirir. Kod, blok üretilmeden önce bilinemez. Sesli okuduğunuzda video "eski"
            olamaz.
          </p>
        </div>
        <div className="step">
          <div className="step-n">4</div>
          <h3>Linki gönderin</h3>
          <p>Karşı taraf dosyayı doğrulama sayfasına bırakır: tek bir saniye bile değiştiyse hangi saniyeden itibaren değiştiği görünür.</p>
        </div>
      </section>

      <section className="why">
        <h2>Neden Monad?</h2>
        <div className="why-grid">
          <div className="why-card">
            <h3>Saniyede bir işlem</h3>
            <p>
              30 saniyelik bir video yaklaşık 32 işlem demek. Monad'ın ~300 ms bloklarıyla bu işlemler video akarken, kuruşun çok altında bir
              maliyetle zincire girer.
            </p>
          </div>
          <div className="why-card">
            <h3>Dar canlılık penceresi</h3>
            <p>
              Kodun türetildiği blok ile o saniyenin mühürlendiği blok arasındaki fark birkaç blok. Yani videonun ne zaman çekildiği saniyeler
              içinde sınırlanır. 12 saniyelik bloklu bir zincirde bu pencere dakikalara çıkar.
            </p>
          </div>
          <div className="why-card">
            <h3>Tek çağrıda makbuz</h3>
            <p>
              Her mühür <code>eth_sendRawTransactionSync</code> ile gönderilir; makbuz aynı çağrıda döner. Kayıt ekranında her saniyenin kaç
              milisaniyede kesinleştiğini canlı görürsünüz.
            </p>
          </div>
          <div className="why-card">
            <h3>Paralellik dostu</h3>
            <p>
              Mühürler ortak bir sayaca yazmaz, sadece olay yayar. Salondaki herkes aynı anda kayıt yapsa bile işlemler birbirini bloklamaz.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
