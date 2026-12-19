// Monad bağlantı ayarları. Değerler Vercel/yerel ortam değişkenlerinden gelir.
import { createPublicClient, fallback, getAbiItem, http, isAddress, type Address, type Hex } from 'viem'
import { monadTestnet } from 'viem/chains'
import { registryAbi } from './registryAbi'

export const chain = monadTestnet
/**
 * RPC adresleri. Monad belgelerindeki herkese açık testnet RPC'leri saniyede ~20 istekle sınırlı;
 * salonda herkes aynı IP'den bağlanınca 429 dönebilir. Bu yüzden sırayla yedeklere geçilir.
 * VITE_MONAD_RPC virgülle ayrılmış bir liste olabilir; verilirse yalnızca o liste kullanılır.
 */
const DEFAULT_RPCS = ['https://monad-testnet.drpc.org', 'https://rpc.ankr.com/monad_testnet', 'https://testnet-rpc.monad.xyz', 'https://rpc-testnet.monadinfra.com']
export const RPC_URLS: string[] = (import.meta.env.VITE_MONAD_RPC as string | undefined)
  ? (import.meta.env.VITE_MONAD_RPC as string).split(',').map((u) => u.trim()).filter(Boolean)
  : DEFAULT_RPCS
export const RPC_URL: string = RPC_URLS[0]
export const EXPLORER_URL: string = (import.meta.env.VITE_EXPLORER_URL || monadTestnet.blockExplorers.default.url).replace(/\/$/, '')

const rawRegistry = import.meta.env.VITE_REGISTRY_ADDRESS as string | undefined
export const REGISTRY: Address | null = rawRegistry && isAddress(rawRegistry) ? rawRegistry : null

/** Monad bloğu ~400 ms; 600 ms'de bir yoklamak arayüzü canlı tutar, RPC sınırını da zorlamaz. */
export const POLL_MS = 600

export const publicClient = createPublicClient({
  chain,
  transport:
    RPC_URLS.length > 1
      ? fallback(
          RPC_URLS.map((u) => http(u, { retryCount: 0 })),
          { retryCount: 2, retryDelay: 200 },
        )
      : http(RPC_URL, { retryCount: 2, retryDelay: 150 }),
  pollingInterval: POLL_MS,
})

/** eth_getLogs sağlayıcılarda 100 blokla sınırlı olabilir; aralıkları buna göre böleriz. */
export const LOG_RANGE = 100n

export const OpenedEvent = getAbiItem({ abi: registryAbi, name: 'Opened' })
export const SealedEvent = getAbiItem({ abi: registryAbi, name: 'Sealed' })
export const ClosedEvent = getAbiItem({ abi: registryAbi, name: 'Closed' })

export const txUrl = (hash: Hex) => `${EXPLORER_URL}/tx/${hash}`
export const addressUrl = (a: Address) => `${EXPLORER_URL}/address/${a}`
export const blockUrl = (n: bigint) => `${EXPLORER_URL}/block/${n.toString()}`

export const short = (h: string, n = 6) => (h.length > 2 * n + 2 ? `${h.slice(0, n + 2)}…${h.slice(-n)}` : h)
