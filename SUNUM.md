# Sunum notları

## İlk 30 saniye

1. **Sorun.** "Araç kiraladınız, iadede 'bu çizik sizden' dediler. Teslimde fotoğraf çekmiştiniz ama 'sonradan çekilmiş' denildi. Kiralamada en sık anlaşmazlık bu."
2. **Neden Monad.** "Mühür videonun her saniyesini çekim sürerken zincire yazar ve kâğıda yazdırdığı kodu son bloktan türetir. 300 ms blok ve 600 ms kesinlik sayesinde bir saniyenin ne zaman çekildiği bir saniyenin altına sıkışıyor; zamanı da tek bir şirket değil, Monad'ın konsensüsü tutuyor."
3. **Canlı demo.** Hemen telefona geçin.

## Demo akışı (yaklaşık 2 dakika)

1. Ana sayfa: sağdaki kod her blokta değişiyor. "Bu kodu kimse önceden bilemez."
2. **Teslim kaydı:** Kiralık bir ekipmanın plakasını/seri numarasını girin. Ekrandaki "Şimdi: Ön / Sağ yan…" yönlendirmesini izleyerek aracın etrafında dönün; çiziği gösterin, kodu kâğıda yazıp kadraja tutun. Sağ panelde her saniyenin kaç ms'de mühürlendiği akıyor.
3. **Karşı taraf onayı:** Salondan bir gönüllü QR'ı kendi telefonuyla okutup "Gördüm, onaylıyorum"a bassın. Onay kayıt ekranına düşer. İşlemi explorer'da açın.
4. **İade kaydı:** "İade kaydı yap" ile aynı plakayla kısa bir kayıt. Önce yanlış plakayı yazıp uyarıyı gösterin: kontrat bunu reddediyor.
5. **Karşılaştırma:** İki video da "birebir aynı". Teslim videosunda çiziğin göründüğü saniyeye ve o saniyenin mühür bloğuna tıklayın: "Bu çizik teslimde vardı; bu saniye şu blokta mühürlendi ve karşı taraf onayladı."

## Zor sorular

**Kayıt dışında içerik değiştirilirse ya da kamera dışı bir yerde hasar varsa?**
Kiralama odağını bu yüzden seçtik: kutu içi gibi görünmeyen bir şey yok, aynı nesne teslimde ve iadede çekiliyor. Kadraj dışını göremeyiz; bu yüzden çekim sırası sabit. Görünmeyen mekanik arıza kapsam dışı.

**Sanal kamera (OBS) ile eski video beslenirse?**
Tarayıcı kameranın gerçek olduğunu donanım düzeyinde kanıtlayamaz, bunu saklamıyoruz. Ama kod kâğıda yazılıp kadraja konuyor ve o saniyeler birkaç blok içinde mühürleniyor; önceden çekilmiş görüntüde o kod olamaz, gerçek zamanlı el yazısı sahtesi üretmek için de kalan süre çok kısa. Tam çözüm: cihaz doğrulamalı yerel uygulama ve C2PA.

**Hasar var/yok kararını kim veriyor? Merkezi bir hakem varsa blokzincir ne çözüyor?**
Kararı blokzincir vermiyor. Çözdüğü şey delilin kendisi üzerindeki kavga: eski mi, kesilmiş mi, sonradan mı çekildi. Bugün delili saklayan taraf (şirketin uygulaması) aynı zamanda anlaşmazlığın tarafı. Mühür'de herkes bağımsız doğrular ve iki taraf aynı kaydı imzalar. Karar verenler aynı kalır, ama aynı gerçeklerden başlar.

**Neden Monad, ucuz bir L2 değil?**
Tek kullanıcının saniyede bir işlemini her zincir taşır; kapasite argümanı yapmıyoruz. Fark iki yerde: kanıt penceresinin darlığı (blok süresi + kesinlik) ve zamanı kimin tuttuğu (çoğu L2'de tek operatörün sıralayıcısı). Ölçekte de kontrat ortak slot kullanmadığı için paralel yürütmeyle çakışmasız çalışıyor.

**Sıkıştırma hash'i bozmaz mı?**
Sıkıştırma hash'ten önce oluyor; tarayıcının kodladığı ham parçaları hash'liyoruz, indirilen dosya aynı baytların birleşimi. Bozan tek şey dosyanın bir platformda yeniden kodlanması.

**Video nerede saklanıyor?**
Cihazda. Doğrulama dosyayı hiçbir yere yüklemeden tarayıcıda yapılır. Kiralamada iki taraf yan yana olduğu için dosya hemen karşı tarafa da gider. Sonraki adım: şifreli olarak içerik adresli depoya yükleme.

**Cüzdan açılır penceresi yok mu?**
Yok. Anahtar tarayıcıda üretilir, işlemler orada imzalanır; gazı operatör sponsorluyor. Kullanıcı MetaMask da seed phrase de görmüyor.

## Kontrol listesi

- [ ] Kontrat Monad testnet'te, adres Vercel'de `VITE_REGISTRY_ADDRESS`
- [ ] `OPERATOR_PRIVATE_KEY` cüzdanı faucet'ten dolu
- [ ] İki telefonda (biri iPhone) teslim → onay → iade → karşılaştırma denendi
- [ ] Kâğıt ve kalem sahnede
- [ ] 15:30 kod kilidi, iki prova
