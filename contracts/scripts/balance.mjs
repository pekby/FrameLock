// npm run balance: deploy cüzdanının Monad testnet bakiyesini gösterir.
import { createPublicClient, formatEther, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { monadTestnet } from 'viem/chains'
import { loadKey } from './key.mjs'

const key = loadKey()
if (!key) {
  console.error('Cüzdan yok. Önce: npm run wallet')
  process.exit(1)
}
const rpc = process.env.RPC_URL ?? monadTestnet.rpcUrls.default.http[0]
const pub = createPublicClient({ chain: monadTestnet, transport: http(rpc) })
const address = privateKeyToAccount(key).address
const [chainId, balance] = await Promise.all([pub.getChainId(), pub.getBalance({ address })])
console.log(`Ağ: chain id ${chainId}${chainId === 10143 ? ' (Monad testnet)' : ''}`)
console.log(`Adres: ${address}`)
console.log(`Bakiye: ${formatEther(balance)} MON`)
if (balance === 0n) console.log('\nBakiye sıfır. Faucet işlemi birkaç saniye sürebilir; bekleyip tekrar deneyin.')
