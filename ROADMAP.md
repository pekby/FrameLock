# Mühür — Yol Haritası (Monad Blitz, teslim 16:30)

## Tek cümle
Mühür, telefondan çekilen bir videonun **her saniyesini, çekim sürerken Monad'a mühürler**. Karşı tarafa giden tek bir link, videonun oynanıp oynanmadığını ve **hangi saniyede** oynandığını gösterir.

## Çözdüğü dert
Araç/ev kiralama, ikinci el kargo, sigorta hasarı: "Bu video eski", "Kesilmiş", "Yapay zekâyla oynanmış" kavgaları.

## Neden Monad (sadece ödeme değil)
| Ne | Neden Monad'a ihtiyaç var |
|---|---|
| Saniyede 1 mühür işlemi | 30 sn'lik video = ~32 işlem. Kuruşun altında maliyet ve 300 ms'lik bloklarla, video akarken mühürlenebiliyor. |
| **Canlılık penceresi** | Ekranda son bloğun hash'inden türetilen 4 haneli kod gösterilir, kullanıcı kodu sesli okur. O saniyeler birkaç blok sonra mühürlenir → video "kod bloğu ile mühür bloğu arasında" çekilmiştir. Pencere birkaç blok (≈1-2 sn). Yavaş bir zincirde bu pencere dakikalara çıkar. |
| `eth_sendRawTransactionSync` | Her mühür tek RPC çağrısıyla gönderilip makbuzu alınır. Arayüz her saniyenin kaç ms'de mühürlendiğini canlı gösterir. |
| Paralellik dostu kontrat | Mühürler sadece olay (event) yayar, ortak bir sayaca yazmaz. Kullanıcılar birbirini bloklamaz. |

Zincir "en geç ne zaman" sorusunu çözer. "En erken ne zaman" sorusunu **canlılık kodu** çözer. İkisi birlikte "bu video tam şu aralıkta çekildi" demektir.

## Mimari
```
web/            Vite + React + TS + viem (statik site, Vercel)
  src/lib/      çekirdek: hash zinciri, canlılık kodu, doğrulama algoritması (testli)
  src/pages/    Ana sayfa (Monad vitrini) · Kaydet · Doğrula
  api/fund.ts   Vercel fonksiyonu: tarayıcı cüzdanına testnet MON gönderir
contracts/      MuhurRegistry.sol + solc derleme + yerel zincirde testler + deploy
```

**Akış:**
1. **Kaydet:** Kamera açılır → `MediaRecorder` 1 sn'lik parçalar üretir → her parçanın SHA-256'sı tarayıcıda alınır → `seal()` işlemi gönderilir. Video cihazdan çıkmaz, zincire sadece hash gider.
2. **Bitir:** `close()` ile zincir hash'i (tüm parçaların zincirlenmiş özeti) yazılır. Video indirilir ve paylaşım linki üretilir.
3. **Doğrula:** Link açılır → oturumun olayları zincirden okunur → video dosyası tarayıcıya bırakılır → olaylardaki boyutlara göre bölünüp hash'lenir → saniye saniye yeşil/kırmızı zaman çizgisi ve kod pencereleri gösterilir.

## Zaman planı
| Saat | Hedef | Durum |
|---|---|---|
| ~12:30 | Kontrat + testler, çekirdek kütüphane + testler, yol haritası | ✅ |
| ~14:30 | Kayıt sayfası uçtan uca (kamera → hash → saniyede 1 işlem → indir + link) | ✅ |
| ~15:00 | Doğrulama sayfası + ana sayfa (canlı blok sayacı) | ✅ |
| 15:00–15:30 | Testnet'e deploy, Vercel'e yayın, 3-4 telefonla gerçek deneme | 👥 takım |
| 15:30 | **Kod kilidi** — sadece hata düzeltme | |
| 15:30–16:15 | Sunum + 2 prova, oynanmış demo videosunu hazırlama | 👥 takım |
| 16:30 | Teslim: public repo + kontrat adresi + demo linki | |

## Takımın yapacakları (kod dışı)
1. **Kontratı deploy et** (`contracts/README` → Remix veya `npm run deploy`). Adresi Vercel'e `VITE_REGISTRY_ADDRESS` olarak gir.
2. **Operatör cüzdanı** aç, faucet'ten MON al, private key'i Vercel'e `OPERATOR_PRIVATE_KEY` olarak gir (sadece Vercel ortam değişkeni; repoya **asla** koyma).
3. Vercel'de projeyi repoya bağla, **Root Directory = `web`**.
4. Demo için bir kutu + önceden hazırlanmış "oynanmış" bir video (orijinali kaydet, sonra 2 sn'sini kesip yeniden dışa aktar).

## Demo senaryosu (3-4 dk)
1. **0:00** Sorun: "Kutu boş geldi / o video eski" kavgası. (20 sn)
2. **0:20** Canlı: kutuyu açarken 15 sn kayıt, ekrandaki kodu sesli oku. HUD'da her saniye "412 ms'de mühürlendi" akar.
3. **1:10** Doğrulama linkini aç, orijinal dosyayı bırak → hepsi yeşil.
4. **1:40** Oynanmış versiyonu bırak → "7. saniyeden itibaren değiştirilmiş", zaman çizgisi kırmızı.
5. **2:10** Neden Monad: canlılık penceresi (kod bloğu → mühür bloğu), saniye başı işlem, ortalama onay süresi.
6. **2:50** Salona QR: herkes 10 sn çeksin, kendi linkini alsın.
7. **3:20** Yol haritası: yerel uygulama + cihaz doğrulama, C2PA dışa aktarımı, kiralama/kargo platform entegrasyonu.

## Bilinen sınırlar (sunumda dürüstçe söyle)
- Video bir platformda yeniden sıkıştırılırsa hash'ler bozulur → orijinal dosya Mühür linkiyle paylaşılmalı.
- Bir saniyenin uzunluğu değiştirilirse sonraki parçalar da uyuşmaz → rapor "X. saniyeden itibaren" der.
- Tarayıcı, kameranın gerçek olduğunu donanım düzeyinde kanıtlayamaz → yol haritası: yerel uygulama + cihaz doğrulama.
- "Mahkemede kesin delil" değil; anlaşmazlığı baştan önleyen güçlü bir kanıt.

## Sonraki adımlar (hackathon sonrası)
- Flaşı bloktan türetilen desenle yakıp söndürme (ekrandan tekrar çekme hilesine karşı, Android).
- Konum taahhüdü (gizlilik korumalı).
- Sıkıştırmaya dayanıklı algısal hash.
- Kiralama/kargo platformları için API ve gömülebilir doğrulama rozeti.
