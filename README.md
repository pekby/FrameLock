# Mühür

**Araç ve ekipman kiralamasında teslim ve iade kaydı.** Teslim videosunun her saniyesi, çekim sürerken Monad'a mühürlenir. Karşı taraf kendi telefonundan onaylar. İade kaydı yalnızca aynı plakalı, kapanmış teslim kaydına bağlanır ve iki video yan yana doğrulanır.

Sorun: kiralamada en sık anlaşmazlık teslim ve iadedeki hasar. Kiracının çektiği fotoğrafın ya da şirketin kendi uygulamasındaki kaydın kanıt değeri tartışmalı: "Bu video eski", "sonradan çekildi", "kesilmiş". Mühür bu tartışmayı bitirir; hasara karar vermez.

> Monad Blitz hackathon projesi. Sunum notları ve zor sorulara cevaplar: [SUNUM.md](SUNUM.md)
>
> **Canlı demo:** https://muhur-taupe.vercel.app
>
> **Monad testnet kontratı:** `0x3d524bfef6c241b71d9ef56c08c5b61b77ffbd60` (blok 89502707). Adres `web/.env.production` dosyasında; Vercel derlemesi bunu otomatik kullanır.

## Akış

1. **Teslim kaydı.** Tarayıcıda kamera açılır, plaka girilir. Kroki çekim sırasını gösterir; kayıt sırasında ekranda "Şimdi: Sağ yan" gibi bir yönlendirme belirir. `MediaRecorder` videoyu 1 saniyelik parçalara böler. Her parçanın SHA-256 özeti tarayıcıda hesaplanır ve hemen bir Monad işlemiyle (`seal`) zincire yazılır. Video cihazdan çıkmaz.
2. **Canlılık kodu.** 20 saniyede bir (60 saniyelik kayıtta 3 kez), son Monad bloğunun hash'inden türetilen 4 haneli kod ekranda belirir. Kullanıcı kodu kâğıda yazıp kadraja tutar ve sesli okur. Kod blok üretilmeden önce bilinemez; önceden çekilmiş bir görüntüde olamaz.
3. **Kapanış ve karşı taraf onayı.** Kök özet (`rootHash`) yazılır. Ekranda QR belirir; karşı taraf kendi telefonuyla okutup `acknowledge` ile aynı kök özeti imzalar. Onay kayıt ekranında görünür.
4. **İade kaydı.** Aynı plakayla açılır. Kontrat iadeyi yalnızca kapanmış, aynı varlık özetine sahip ve daha önce iadesi alınmamış bir teslim kaydına bağlar.
5. **Doğrulama ve karşılaştırma.** Link açılır; oturum durumu kontrat depolamasından, mühürler olaylardan okunur. Video dosyası sayfaya bırakılır, zincirdeki boyutlara göre bölünüp tarayıcıda hash'lenir. Sonuç saniye saniye gösterilir. Karşılaştırma sayfası teslim ve iadeyi yan yana açar.

## Kontrattaki kurallar (`MuhurRegistry.sol`)

| Fonksiyon | Kural |
|---|---|
| `open(sid, kind, assetRef, pairSid, mime)` | Teslim (`kind=0`) eşleşmesiz açılır. İade (`kind=1`) yalnızca kapanmış, aynı `assetRef`'li bir teslime bağlanır; her teslimin tek iadesi olur ve eşleşme iki yönde yazılır. |
| `seal(sid, index, chunkHash, size, challengeBlock)` | Yalnızca oturumu açan cüzdan, kapanmadan önce. Depolamaya yazmaz, olay yayar. Sıra şartı yok; geciken mühür sonradan gelebilir. |
| `close(sid, count, rootHash)` | Sayı, kök özet ve kapanış bloğu depolamaya yazılır. |
| `acknowledge(sid, rootHash)` | Kapanmış kayıtta, kaydı yapan dışındaki biri, kök özet eşleşiyorsa, bir kez. |

Plakanın kendisi zincire yazılmaz; `keccak256("muhur:asset:" + normalize(plaka))` yazılır. Linkte plaka varsa sayfa özeti yeniden hesaplayıp eşleşmeyi gösterir.

Ölçülen gaz: `open` teslim ~73.700, `open` iade ~120.700, `seal` ~27.800, `acknowledge` ~33.800. Monad ücreti gaz limitine göre kestiği için limitler tahminin %30 üstünde sıkı tutulur.

## Neden Monad?

| | |
|---|---|
| **Dar kanıt penceresi** | Kodun göründüğü saniye, kod bloğu ile mühür bloğu arasında çekilmiş olmalı. 300 ms blok ve 600 ms kesinlikle bu aralık insanın tepki süresine iner; 2 sn bloklu bir L2'de birkaç kat, 12 sn'lik bloklarda on kat genişler. |
| **Tarafsız saat** | Çoğu L2'de işlemleri tek bir operatörün sıralayıcısı dizer. Delilin değeri zamanı kimsenin kontrol etmemesinde. Monad bu hızı merkezi sıralayıcı olmadan, konsensüsle verir. |
| **`eth_sendRawTransactionSync`** | Her mühür tek çağrıda gönderilip makbuzu alınır. Kayıt ekranı her saniyenin kaç ms'de kesinleştiğini canlı gösterir. |
| **Paralel yürütmeye uygun** | Global sayaç ya da ortak slot yok; her yazma kendi oturumunun slotlarına gider. Bir filonun bütün teslimleri aynı anda mühürlense de işlemler birbirine çakışmaz. |

## Bilinen sınırlar

- Kadraj dışını göremez. Bu yüzden çekim sırası sabit ve kayıt ekranı yönlendirir: ön, sağ yan, arka, sol yan, iç mekân, gösterge; her nokta 10 saniye, kod 20 saniyede bir değişir.
- Hasarın kimden olduğuna karar vermez. Karar taraflarda, eksperde, hakem heyetinde kalır; onlara tartışmasız bir başlangıç kaydı verir.
- Tarayıcı, kameranın gerçek olduğunu donanım düzeyinde kanıtlayamaz. Kâğıda yazılan kod önceden çekilmiş görüntüyü dışarıda bırakır. Sonraki adım: cihaz doğrulamalı yerel uygulama (Play Integrity / App Attest) ve C2PA.
- Onaylayan adresin kime ait olduğu zincir dışında kalır. Gerçek üründe telefon doğrulaması ya da taraf adresinin önceden belirlenmesi gerekir.
- Video bir platformda yeniden sıkıştırılırsa hash'ler uyuşmaz. Dosya AirDrop, Bluetooth ya da dosya olarak paylaşılmalı. iPhone Safari (MP4 parçaları) gerçek cihazda henüz test edilmedi.
- Dosya cihazda kalır; kaybolabilir ya da gösterilmeyebilir. Sonraki adım: tarayıcıda şifrelenip içerik adresli depoya yükleme, anahtar linkin `#` kısmında.

## Depo yapısı

```
contracts/   MuhurRegistry.sol, solc-js ile derleme, yerel zincirde 11 test, deploy scripti
web/         Vite + React + TypeScript + viem
  src/lib/        muhur.ts (hash zinciri, canlılık kodu, doğrulama, plaka özeti; testli), session.ts, sealer.ts, chain.ts, wallet.ts
  src/pages/      Home, Record (teslim/iade), Records (Kayıtlarım), Ack (karşı taraf onayı), Verify, Compare
  src/components/ SessionPanel, AckQr, Plate
  api/fund.ts     Vercel fonksiyonu: tarayıcı cüzdanına testnet MON gönderir (gaz sponsorluğu)
ROADMAP.md   ilk plan
SUNUM.md     sunum akışı ve zor sorular
```

## Hızlı kurulum (takım için)

### 1) Kontratı Monad testnet'e deploy et
```bash
cd contracts
npm install
npm test                          # 11 test
PRIVATE_KEY=0x... npm run deploy  # adresi not al
```
Remix ile deploy için: [contracts/README.md](contracts/README.md). Private key'i asla repoya ya da sohbete yazmayın.

### 2) Vercel'de yayınla
1. Vercel → New Project → bu repoyu seç → **Root Directory: `web`** (framework: Vite).
2. Environment Variables:
   - `VITE_REGISTRY_ADDRESS` = deploy ettiğin adres
   - `OPERATOR_PRIVATE_KEY` = faucet'ten doldurulmuş **ayrı bir testnet cüzdanı** (kayıt yapanların tarayıcı cüzdanını otomatik doldurur)
   - İsteğe bağlı: `FUND_AMOUNT_MON` (varsayılan 0.6), `VITE_MONAD_RPC` / `MONAD_RPC_URL` (salonda çok kişi kullanacaksa kendi RPC'niz)
3. Deploy. Kamera için HTTPS gerekir; Vercel adresi HTTPS'tir.

### 3) Yerelde geliştir
```bash
cd web
cp .env.example .env.local        # VITE_REGISTRY_ADDRESS'i doldur
npm install
npm run dev                       # http://localhost:5173
npm test                          # 15 test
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
Bu kurulumla Chrome'un sahte kamerasıyla doğrulandı: teslim kaydı (7 sn) → kaydı yapan cihazdan onay denemesi engellendi → ikinci tarayıcıdan karşı taraf onayı, kayıt ekranında göründü → yanlış plakayla iade engellendi → doğru plakayla iade (5 sn) → karşılaştırma sayfasında iki video da "birebir aynı, kök özet doğrulandı". Önceki sürümde ayrıca: tek baytı değişmiş kopya → "3. saniye değiştirilmiş"; ortasından kesilmiş kopya → "2. saniyeden itibaren uyuşmuyor".
