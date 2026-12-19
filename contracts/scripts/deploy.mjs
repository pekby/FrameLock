// Kullanım:
//   PRIVATE_KEY=0x... npm run deploy                 (Monad testnet)
//   PRIVATE_KEY=0x... RPC_URL=https://... npm run deploy
// Private key'i asla repoya koymayın; sadece komut satırında ortam değişkeni olarak verin.
import { readFileSync } from 'node:fs'
import { createWalletClient, createPublicClient, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { monadTestnet } from 'viem/chains'

const pk = process.env.PRIVATE_KEY
if (!pk) {
  console.error('PRIVATE_KEY ortam değişkeni gerekli.')
  process.exit(1)
}
const rpc = process.env.RPC_URL ?? monadTestnet.rpcUrls.default.http[0]
const { abi, bytecode } = JSON.parse(readFileSync(new URL('../out/MuhurRegistry.json', import.meta.url)))

const account = privateKeyToAccount(pk)
const wallet = createWalletClient({ account, chain: monadTestnet, transport: http(rpc) })
const pub = createPublicClient({ chain: monadTestnet, transport: http(rpc) })

console.log(`Deploy eden: ${account.address}`)
const hash = await wallet.deployContract({ abi, bytecode })
const receipt = await pub.waitForTransactionReceipt({ hash })
console.log(`MuhurRegistry adresi: ${receipt.contractAddress}`)
console.log(`Blok: ${receipt.blockNumber}`)
console.log(`\nVercel ortam değişkeni: VITE_REGISTRY_ADDRESS=${receipt.contractAddress}`)
