// npm run wallet: testnet deploy cüzdanı oluşturur (yoksa) ve adresini gösterir.
// Anahtar ekrana yazılmaz; contracts/.env.deployer dosyasında saklanır.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { KEY_FILE, loadKey } from './key.mjs'

let key = loadKey()
if (!key) {
  key = generatePrivateKey()
  writeFileSync(KEY_FILE, `# Mühür testnet deploy cüzdanı. Paylaşmayın, repoya eklemeyin.\nPRIVATE_KEY=${key}\n`)
  console.log(`Yeni cüzdan oluşturuldu. Anahtar şu dosyada: ${fileURLToPath(KEY_FILE)}`)
} else {
  console.log('Mevcut cüzdan kullanılıyor.')
}
const address = privateKeyToAccount(key).address
console.log(`\nCüzdan adresi: ${address}`)
console.log('\nBu adresi https://faucet.monad.xyz sayfasına yapıştırıp test MON isteyin, sonra: npm run balance')
