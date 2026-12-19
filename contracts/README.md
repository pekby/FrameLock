# MuhurRegistry kontratı

Her saniyelik video parçasının SHA-256 özetini olay (event) olarak zincire yazar.

```bash
npm install
npm test        # solc ile derler, yerel zincirde 6 test koşar
```

## Monad testnet'e deploy

**Seçenek A — komut satırı (önerilen):**
```bash
PRIVATE_KEY=0x... npm run deploy
# farklı RPC için: RPC_URL=https://... PRIVATE_KEY=0x... npm run deploy
```
Private key'i asla repoya ya da sohbete yazmayın; sadece kendi terminalinizde ortam değişkeni olarak verin.

**Seçenek B — Remix:**
1. https://remix.ethereum.org → `src/MuhurRegistry.sol` içeriğini yapıştırın.
2. Compiler 0.8.28, EVM version `shanghai`, optimizer açık.
3. Deploy & Run → Environment: "Injected Provider - MetaMask" (MetaMask'te Monad Testnet seçili) → Deploy.

Çıkan adresi web uygulamasına `VITE_REGISTRY_ADDRESS` olarak verin.

## Tasarım notları
- `seal()` depolamaya yazmaz, sadece okur ve olay yayar. Kullanıcılar ortak bir slota yazmadığı için işlemleri Monad'ın paralel yürütmesinde birbirine çakışmaz.
- Sıra kontrolü yok: işlemler aynı göndericiden nonce sırasıyla gelir. Bir işlem düşse bile sonrakiler reddedilmez; doğrulama sayfası her `index` için ilk olayı esas alır.
