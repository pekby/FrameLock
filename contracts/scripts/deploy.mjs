// Kullanım:
//   npm run wallet && npm run deploy                 (anahtar contracts/.env.deployer'da)
//   PRIVATE_KEY=0x... npm run deploy                 (Monad testnet)
//   PRIVATE_KEY=0x... RPC_URL=https://... npm run deploy
// Private key'i asla repoya ya da sohbete koymayın.
import { readFileSync } from 'node:fs'
import { createWalletClient, createPublicClient, formatEther, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { monadTestnet } from 'viem/chains'
import { loadKey } from './key.mjs'

const pk = loadKey()
if (!pk) {
  console.error('Cüzdan yok. Önce: npm run wallet (ya da PRIVATE_KEY ortam değişkeni verin)')
  process.exit(1)
}
const rpc = process.env.RPC_URL ?? monadTestnet.rpcUrls.default.http[0]
const { abi, bytecode } = JSON.parse(readFileSync(new URL('../out/MuhurRegistry.json', import.meta.url)))

const account = privateKeyToAccount(pk)
const wallet = createWalletClient({ account, chain: monadTestnet, transport: http(rpc) })
const pub = createPublicClient({ chain: monadTestnet, transport: http(rpc) })

console.log(`Deploy eden: ${account.address}`)
const balance = await pub.getBalance({ address: account.address })
if (balance === 0n) {
  console.error('Bu cüzdanda MON yok. https://faucet.monad.xyz sayfasından alıp tekrar deneyin (bakiye: npm run balance).')
  process.exit(1)
}
console.log(`Bakiye: ${formatEther(balance)} MON`)
const hash = await wallet.deployContract({ abi, bytecode })
const receipt = await pub.waitForTransactionReceipt({ hash })
console.log(`MuhurRegistry adresi: ${receipt.contractAddress}`)
console.log(`Blok: ${receipt.blockNumber}`)
console.log(`\nVercel ortam değişkeni: VITE_REGISTRY_ADDRESS=${receipt.contractAddress}`)
