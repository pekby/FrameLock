# Mühür

**Videonuz çekilirken her saniyesi Monad'a mühürlenir.** Karşı tarafa giden tek bir link, videonun oynanıp oynanmadığını ve hangi saniyede oynandığını gösterir.

Araç teslimi, kargo kutusu açılışı, ev çıkışı, sigorta hasarı: "Bu video eski", "kesilmiş", "yapay zekâyla oynanmış" kavgalarını bitirmek için.

> Monad Blitz hackathon projesi. Yol haritası, demo senaryosu ve bilinen sınırlar: [ROADMAP.md](ROADMAP.md)

## Nasıl çalışır?

1. **Kaydet** — Tarayıcıdan kamera açılır. `MediaRecorder` videoyu 1 saniyelik parçalara böler. Her parçanın SHA-256 özeti tarayıcıda hesaplanır ve hemen bir Monad işlemiyle (`seal`) zincire yazılır. Video cihazdan çıkmaz.
2. **Canlılık kodu** — 5 saniyede bir, son Monad bloğunun hash'inden türetilen 4 haneli bir kod ekranda belirir; kullanıcı kodu sesli okur. Kod, blok üretilmeden önce bilinemez. Bu yüzden o saniyeler "kod bloğu ile mühür bloğu arasında" çekilmiş demektir.
3. **Kapat** — Tüm parçaların zincirlenmiş özeti (`rootHash`) yazılır. Video indirilir, doğrulama linki üretilir.
4. **Doğrula** — Link açılır, oturumun olayları zincirden okunur. Video dosyası sayfaya bırakılır, olaylardaki boyutlara göre bölünüp tarayıcıda hash'lenir. Sonuç saniye saniye gösterilir (eşleşiyor / değiştirilmiş / eksik) ve kod pencereleri listelenir.

## Neden Monad?

| | |
|---|---|
| **Saniyede bir işlem** | 30 sn'lik video ≈ 32 işlem. 300 ms'lik bloklar ve düşük ücretle video akarken mühürlenebiliyor. |
| **Dar canlılık penceresi** | Kod bloğu → ilk mühür arası birkaç blok. Videonun ne zaman çekildiği saniyeler içinde sınırlanıyor. |
| **`eth_sendRawTransactionSync`** | Her mühür tek çağrıda gönderilip makbuzu alınıyor. Kayıt ekranı her saniyenin kaç ms'de kesinleştiğini canlı gösteriyor. |
| **Paralellik dostu kontrat** | `seal()` ortak bir sayaca yazmaz, sadece olay yayar. Aynı anda kayıt yapan kullanıcılar birbirini bloklamaz. |

## Depo yapısı

```
contracts/   MuhurRegistry.sol · solc-js ile derleme · yerel zincirde testler · deploy scripti
web/         Vite + React + TypeScript + viem
  src/lib/     muhur.ts (hash zinciri, canlılık kodu, doğrulama — testli), sealer.ts, chain.ts, wallet.ts
  src/pages/   Home (Monad vitrini) · Record (Kaydet) · Verify (Doğrula)
  api/fund.ts  Vercel fonksiyonu: tarayıcı cüzdanına testnet MON gönderir
ROADMAP.md   plan, demo senaryosu, sınırlar
```

## Hızlı kurulum (takım için)

### 1) Kontratı Monad testnet'e deploy et
```bash
cd contracts
npm install
npm test                          # 6 test
PRIVATE_KEY=0x... npm run deploy  # adresi not al
```
Remix ile deploy için: [contracts/README.md](contracts/README.md). Private key'i asla repoya ya da sohbete yazmayın.

### 2) Vercel'de yayınla
1. Vercel → New Project → bu repoyu seç → **Root Directory: `web`** (framework: Vite).
2. Environment Variables:
   - `VITE_REGISTRY_ADDRESS` = deploy ettiğin adres
   - `OPERATOR_PRIVATE_KEY` = faucet'ten doldurulmuş **ayrı bir testnet cüzdanı** (kayıt yapanların tarayıcı cüzdanını otomatik doldurur)
   - İsteğe bağlı: `FUND_AMOUNT_MON` (varsayılan 0.3), `VITE_MONAD_RPC` / `MONAD_RPC_URL` (salonda çok kişi kullanacaksa kendi RPC'niz)
3. Deploy. Kamera için HTTPS gerekir; Vercel adresi HTTPS'tir.

### 3) Yerelde geliştir
```bash
cd web
cp .env.example .env.local        # VITE_REGISTRY_ADDRESS'i doldur
npm install
npm run dev                       # http://localhost:5173
npm test                          # 12 test
```
Yerelde `/api/fund` çalışmaz. Kayıt sayfasındaki **"MetaMask'ten doldur"** butonuyla tarayıcı cüzdanını doldurabilirsiniz.

## Testnet olmadan uçtan uca test

Monad testnet'in chain id'siyle (10143) yerel bir zincir açıp tüm akışı deneyebilirsiniz:
```bash
# terminal 1
cd contracts && npx ganache --chain.chainId 10143 --chain.hardfork shanghai --wallet.deterministic
# terminal 2 (ganache'ın yazdığı ilk test hesabının anahtarıyla)
cd contracts && PRIVATE_KEY=0x<ganache-hesap-0> RPC_URL=http://127.0.0.1:8545 npm run deploy
cd ../web && VITE_MONAD_RPC=http://127.0.0.1:8545 VITE_REGISTRY_ADDRESS=0x<adres> npm run dev
```
Bu kurulumla doğrulandı: orijinal video → "birebir aynı, kök özet doğrulandı"; tek baytı değişmiş kopya → "3. saniye değiştirilmiş"; ortasından kesilmiş kopya → "2. saniyeden itibaren uyuşmuyor".

## Bilinen sınırlar
- Video bir platformda yeniden sıkıştırılırsa hash'ler uyuşmaz. Orijinal dosya Mühür linkiyle paylaşılmalı.
- Tarayıcı, kameranın gerçek olduğunu donanım düzeyinde kanıtlayamaz. Yol haritasında yerel uygulama + cihaz doğrulama var.
- Kanıt değeri güçlüdür ama "mahkemede kesin delil" iddiası taşımaz.
