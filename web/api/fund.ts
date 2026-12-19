// Vercel sunucusuz fonksiyonu: tarayıcı cüzdanına testnet MON gönderir.
// Ortam değişkenleri (Vercel → Settings → Environment Variables):
//   OPERATOR_PRIVATE_KEY  (zorunlu) faucet'ten doldurulmuş testnet cüzdanının anahtarı
//   FUND_AMOUNT_MON       (isteğe bağlı, varsayılan 0.3)
//   MONAD_RPC_URL         (isteğe bağlı)
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createPublicClient, createWalletClient, fallback, http, isAddress, parseEther, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { monadTestnet } from 'viem/chains'

const recent = new Map<string, number>()
const COOLDOWN_MS = 60_000
let queue: Promise<unknown> = Promise.resolve()

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Sadece POST.' })

  const pk = process.env.OPERATOR_PRIVATE_KEY as Hex | undefined
  if (!pk) return res.status(503).json({ error: 'Otomatik fonlama kapalı (OPERATOR_PRIVATE_KEY tanımlı değil).' })

  const body = typeof req.body === 'string' ? safeJson(req.body) : req.body
  const address = body?.address as string | undefined
  if (!address || !isAddress(address)) return res.status(400).json({ error: 'Geçersiz adres.' })

  const key = address.toLowerCase()
  const last = recent.get(key) ?? 0
  if (Date.now() - last < COOLDOWN_MS) return res.status(429).json({ error: 'Bu adres az önce dolduruldu; bir dakika bekleyin.' })

  const amount = parseEther(process.env.FUND_AMOUNT_MON ?? '0.3')
  // MONAD_RPC_URL verilmezse herkese açık testnet RPC'leri arasında sırayla yedeğe geçilir (429'a karşı).
  const rpcs = process.env.MONAD_RPC_URL
    ? process.env.MONAD_RPC_URL.split(',').map((u) => u.trim())
    : ['https://monad-testnet.drpc.org', 'https://rpc.ankr.com/monad_testnet', 'https://testnet-rpc.monad.xyz', 'https://rpc-testnet.monadinfra.com']
  const transport = () => (rpcs.length > 1 ? fallback(rpcs.map((u) => http(u, { retryCount: 0 })), { retryCount: 2 }) : http(rpcs[0]))
  const pub = createPublicClient({ chain: monadTestnet, transport: transport() })

  try {
    const balance = await pub.getBalance({ address: address as Address })
    if (balance >= amount) return res.status(200).json({ funded: false, reason: 'Bakiye zaten yeterli.' })

    recent.set(key, Date.now())
    const wallet = createWalletClient({ account: privateKeyToAccount(pk), chain: monadTestnet, transport: transport() })
    // Aynı örnekteki istekler sıraya girer ki operatör nonce'u çakışmasın.
    const send = async (): Promise<Hex> => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await wallet.sendTransaction({ to: address as Address, value: amount - balance })
        } catch (e) {
          const msg = String((e as Error)?.message ?? e).toLowerCase()
          if (attempt < 2 && (msg.includes('nonce') || msg.includes('replacement'))) continue
          throw e
        }
      }
    }
    const p = queue.then(send)
    queue = p.catch(() => {})
    const txHash = await p
    await pub.waitForTransactionReceipt({ hash: txHash, pollingInterval: 300, timeout: 15_000 })
    return res.status(200).json({ funded: true, txHash })
  } catch (e) {
    recent.delete(key)
    return res.status(500).json({ error: `Fonlama başarısız: ${(e as Error)?.message ?? String(e)}` })
  }
}

function safeJson(s: string) {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}
