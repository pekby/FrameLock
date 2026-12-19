// npm run balance: deploy cüzdanının Monad testnet bakiyesini gösterir.
import { createPublicClient, fallback, formatEther, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { monadTestnet } from 'viem/chains'
import { loadKey } from './key.mjs'

const key = loadKey()
if (!key) {
  console.error('Cüzdan yok. Önce: npm run wallet')
  process.exit(1)
}
// RPC_URL verilmezse herkese açık testnet RPC'leri arasında sırayla yedeğe geçilir (429'a karşı).
const RPCS = process.env.RPC_URL ? [process.env.RPC_URL] : ['https://monad-testnet.drpc.org', 'https://rpc.ankr.com/monad_testnet', 'https://testnet-rpc.monad.xyz', 'https://rpc-testnet.monadinfra.com']
const transport = () => (RPCS.length > 1 ? fallback(RPCS.map((u) => http(u, { retryCount: 0 })), { retryCount: 2 }) : http(RPCS[0]))
const pub = createPublicClient({ chain: monadTestnet, transport: transport() })
const address = privateKeyToAccount(key).address
const [chainId, balance] = await Promise.all([pub.getChainId(), pub.getBalance({ address })])
console.log(`Ağ: chain id ${chainId}${chainId === 10143 ? ' (Monad testnet)' : ''}`)
console.log(`Adres: ${address}`)
console.log(`Bakiye: ${formatEther(balance)} MON`)
if (balance === 0n) console.log('\nBakiye sıfır. Faucet işlemi birkaç saniye sürebilir; bekleyip tekrar deneyin.')
