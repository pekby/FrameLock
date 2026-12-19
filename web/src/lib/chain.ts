// Monad bağlantı ayarları. Değerler Vercel/yerel ortam değişkenlerinden gelir.
import { createPublicClient, getAbiItem, http, isAddress, type Address, type Hex } from 'viem'
import { monadTestnet } from 'viem/chains'
import { registryAbi } from './registryAbi'

export const chain = monadTestnet
export const RPC_URL: string = import.meta.env.VITE_MONAD_RPC || monadTestnet.rpcUrls.default.http[0]
export const EXPLORER_URL: string = (import.meta.env.VITE_EXPLORER_URL || monadTestnet.blockExplorers.default.url).replace(/\/$/, '')

const rawRegistry = import.meta.env.VITE_REGISTRY_ADDRESS as string | undefined
export const REGISTRY: Address | null = rawRegistry && isAddress(rawRegistry) ? rawRegistry : null

/** Monad bloğu ~300 ms; arayüzü canlı tutmak için 400 ms'de bir yoklarız. */
export const POLL_MS = 400

export const publicClient = createPublicClient({
  chain,
  transport: http(RPC_URL, { retryCount: 2, retryDelay: 150 }),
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
