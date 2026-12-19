# Kontrat deploy (Monad testnet)

## En kısa yol: MetaMask ve Foundry olmadan

Node.js 18+ yeterli. PowerShell, Terminal ya da Git Bash'te:

```bash
cd contracts
npm install
npm run wallet     # testnet cüzdanı oluşturur, adresi yazar (anahtar .env.deployer'da, git'e girmez)
# adresi https://faucet.monad.xyz sayfasına yapıştırıp test MON isteyin
npm run balance    # bakiye ve chain id (10143) kontrolü
npm run deploy     # derler ve deploy eder; kontrat adresini yazar
```

Aynı cüzdan Vercel'deki `OPERATOR_PRIVATE_KEY` için de kullanılabilir: değer `.env.deployer` dosyasındaki `PRIVATE_KEY=` satırıdır. Bu dosyayı paylaşmayın, sohbete ya da repoya yapıştırmayın.


Her saniyelik video parçasının SHA-256 özetini olay (event) olarak zincire yazar.

```bash
npm install
npm test        # solc ile derler, yerel zincirde 11 test koşar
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
