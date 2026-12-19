// Tarayıcı cüzdanı: saniyede bir imza için açılır pencere olmadan çalışan, sadece testnet'e
// özel, tarayıcıda saklanan bir anahtar. Kullanıcı hiçbir cüzdan eklentisi kurmak zorunda kalmaz.
import { createWalletClient, custom, formatEther, numberToHex, parseEther, type Address, type Hex } from 'viem'
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts'
import { chain, publicClient } from './chain'

const STORAGE_KEY = 'muhur.burner.v1'

export function getBurner(): PrivateKeyAccount {
  let pk: Hex | null = null
  try {
    pk = localStorage.getItem(STORAGE_KEY) as Hex | null
  } catch {
    /* gizli sekme vb. */
  }
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    pk = generatePrivateKey()
    try {
      localStorage.setItem(STORAGE_KEY, pk)
    } catch {
      /* depolama yoksa oturum boyunca bellekte kalır */
    }
  }
  return privateKeyToAccount(pk)
}

export async function getBalance(address: Address): Promise<bigint> {
  return publicClient.getBalance({ address })
}

export const fmtMon = (wei: bigint, digits = 4) => `${Number(formatEther(wei)).toFixed(digits)} MON`

/** Vercel'deki /api/fund uç noktasından testnet MON ister. */
export async function requestFunding(address: Address): Promise<{ funded: boolean; txHash?: Hex; message?: string }> {
  const res = await fetch('/api/fund', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ address }),
  })
  let body: { funded?: boolean; txHash?: Hex; error?: string; reason?: string } = {}
  try {
    body = await res.json()
  } catch {
    /* API yoksa (yerel geliştirme) gövde boş gelir */
  }
  if (!res.ok) throw new Error(body.error || `Fonlama servisi yanıt vermedi (${res.status}).`)
  return { funded: Boolean(body.funded), txHash: body.txHash, message: body.reason }
}

type Eip1193 = { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> }

/** Yedek yol: kullanıcının MetaMask vb. cüzdanından tarayıcı cüzdanına MON gönderir. */
export async function fundFromInjected(to: Address, amountMon = '0.6'): Promise<Hex> {
  const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum
  if (!eth) throw new Error('Tarayıcıda bir cüzdan eklentisi (MetaMask vb.) bulunamadı.')
  const [from] = (await eth.request({ method: 'eth_requestAccounts' })) as Address[]
  const chainIdHex = numberToHex(chain.id)
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chainIdHex }] })
  } catch {
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: chainIdHex,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: chain.rpcUrls.default.http,
          blockExplorerUrls: [chain.blockExplorers.default.url],
        },
      ],
    })
  }
  const wallet = createWalletClient({ account: from, chain, transport: custom(eth) })
  return wallet.sendTransaction({ to, value: parseEther(amountMon) })
}
