// Saniyede bir mühür gönderen modül.
// - Nonce'u yerelde sayar, her işlemi onay beklemeden imzalar (sıra = index sırası).
// - Gaz limiti bir kez ölçülür ve sıkı tutulur: Monad ücreti gaz limitine göre keser.
// - Gönderim eth_sendRawTransactionSync ile yapılır: tek çağrıda makbuz döner; desteklenmezse
//   eth_sendRawTransaction + makbuz yoklamasına düşer.
import { encodeFunctionData, keccak256, type Address, type Hex, type TransactionReceipt } from 'viem'
import type { PrivateKeyAccount } from 'viem/accounts'
import { sendRawTransactionSync } from 'viem/actions'
import { chain, publicClient, REGISTRY } from './chain'
import { registryAbi } from './registryAbi'

export interface SealResult {
  index: number
  txHash: Hex
  blockNumber: bigint
  blockHash: Hex
  /** İmzadan makbuza kadar geçen süre. */
  latencyMs: number
  feeWei: bigint
}

const GAS_HEADROOM_NUM = 13n // %30 pay
const GAS_HEADROOM_DEN = 10n

export class Sealer {
  readonly account: PrivateKeyAccount
  readonly sid: Hex
  private readonly to: Address
  private nonce = 0
  private gasSeal = 0n
  private maxFeePerGas = 0n
  private maxPriorityFeePerGas = 0n
  private syncSupported = true
  private signQueue: Promise<unknown> = Promise.resolve()
  private pending = new Set<Promise<unknown>>()
  openBlock: bigint | null = null
  closeBlock: bigint | null = null

  constructor(account: PrivateKeyAccount, sid: Hex) {
    if (!REGISTRY) throw new Error('VITE_REGISTRY_ADDRESS tanımlı değil.')
    this.account = account
    this.sid = sid
    this.to = REGISTRY
  }

  /** Ücretleri ve nonce'u alır, oturumu açar, seal() için gazı ölçer. */
  async open(mimeType: string): Promise<SealResult> {
    const [fees, nonce] = await Promise.all([
      publicClient.estimateFeesPerGas(),
      publicClient.getTransactionCount({ address: this.account.address, blockTag: 'pending' }),
    ])
    this.maxFeePerGas = fees.maxFeePerGas
    this.maxPriorityFeePerGas = fees.maxPriorityFeePerGas
    this.nonce = nonce

    const openData = encodeFunctionData({ abi: registryAbi, functionName: 'open', args: [this.sid, mimeType] })
    const openGas = await publicClient.estimateGas({ account: this.account.address, to: this.to, data: openData })
    const res = await this.sendSigned(-1, openData, withHeadroom(openGas))
    this.openBlock = res.blockNumber

    const sampleData = this.sealData(0, `0x${'ab'.repeat(32)}`, 1_000_000, 1n)
    const est = await publicClient.estimateGas({ account: this.account.address, to: this.to, data: sampleData })
    this.gasSeal = withHeadroom(est)
    return res
  }

  /** Tahmini oturum maliyeti (bakiye kontrolü için). */
  static estimateCost(seconds: number, gasPerTx = 60_000n, maxFeePerGas = 0n): bigint {
    return BigInt(seconds + 2) * gasPerTx * maxFeePerGas
  }

  get feePerGas(): bigint {
    return this.maxFeePerGas
  }

  /**
   * Bir parçayı mühürler. İmza sırası çağrı sırasıyla aynıdır (nonce = index sırası);
   * gönderimler eşzamanlı ilerleyebilir.
   */
  seal(index: number, chunkHash: Hex, size: number, challengeBlock: bigint): Promise<SealResult> {
    const data = this.sealData(index, chunkHash, size, challengeBlock)
    const p = this.sendSigned(index, data, this.gasSeal)
    this.track(p)
    return p
  }

  async close(count: number, rootHash: Hex): Promise<SealResult> {
    await this.drain()
    const data = encodeFunctionData({ abi: registryAbi, functionName: 'close', args: [this.sid, count, rootHash] })
    const gas = withHeadroom(await publicClient.estimateGas({ account: this.account.address, to: this.to, data }))
    const res = await this.sendSigned(-2, data, gas)
    this.closeBlock = res.blockNumber
    return res
  }

  /** Bekleyen tüm mühürlerin bitmesini bekler. */
  async drain(): Promise<void> {
    await this.signQueue
    while (this.pending.size) await Promise.allSettled([...this.pending])
  }

  private sealData(index: number, chunkHash: Hex, size: number, challengeBlock: bigint): Hex {
    return encodeFunctionData({
      abi: registryAbi,
      functionName: 'seal',
      args: [this.sid, index, chunkHash, size, challengeBlock],
    })
  }

  private track(p: Promise<unknown>) {
    this.pending.add(p)
    p.finally(() => this.pending.delete(p)).catch(() => {})
  }

  private sendSigned(index: number, data: Hex, gas: bigint): Promise<SealResult> {
    // İmzalar sırayla atılır ki nonce'lar index sırasını izlesin.
    const signed = this.signQueue.then(async () => {
      const nonce = this.nonce++
      const raw = await this.account.signTransaction({
        chainId: chain.id,
        type: 'eip1559',
        to: this.to,
        data,
        nonce,
        gas,
        maxFeePerGas: this.maxFeePerGas,
        maxPriorityFeePerGas: this.maxPriorityFeePerGas,
      })
      return { raw, started: performance.now() }
    })
    this.signQueue = signed.catch(() => {})
    return signed.then(async ({ raw, started }) => {
      const receipt = await this.broadcast(raw)
      if (receipt.status !== 'success') throw new Error(`Mühür işlemi geri döndü (index ${index}).`)
      return {
        index,
        txHash: receipt.transactionHash,
        blockNumber: receipt.blockNumber,
        blockHash: receipt.blockHash,
        latencyMs: Math.round(performance.now() - started),
        feeWei: receipt.gasUsed * (receipt.effectiveGasPrice ?? this.maxFeePerGas),
      }
    })
  }

  private async broadcast(raw: Hex, attempt = 0): Promise<TransactionReceipt> {
    const hash = keccak256(raw)
    if (this.syncSupported) {
      try {
        return await sendRawTransactionSync(publicClient, { serializedTransaction: raw })
      } catch (e) {
        if (errText(e).includes('insufficient funds')) throw insufficient()
        // İşlem zincire girmiş olabilir; girmemişse senkron yolu kapatıp normal gönderime düş.
        const landed = await this.receiptIfLanded(hash, 1_500)
        if (landed) return landed
        this.syncSupported = false
        console.warn('eth_sendRawTransactionSync kullanılamadı, normal gönderime geçiliyor:', errText(e).slice(0, 200))
      }
    }
    try {
      await publicClient.sendRawTransaction({ serializedTransaction: raw })
      return await publicClient.waitForTransactionReceipt({ hash, pollingInterval: 250, timeout: 20_000 })
    } catch (e) {
      if (errText(e).includes('insufficient funds')) throw insufficient()
      // Yanıt kaybolmuş ama işlem zincire girmiş olabilir: önce hash'ten makbuza bak.
      const landed = await this.receiptIfLanded(hash, 3_000)
      if (landed) return landed
      // Aynı imzalı işlemi yeniden göndermek güvenlidir (aynı nonce, aynı hash).
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)))
        return this.broadcast(raw, attempt + 1)
      }
      throw e
    }
  }

  private async receiptIfLanded(hash: Hex, timeout: number): Promise<TransactionReceipt | null> {
    try {
      return await publicClient.waitForTransactionReceipt({ hash, pollingInterval: 250, timeout })
    } catch {
      return null
    }
  }
}

function insufficient() {
  return new Error('Tarayıcı cüzdanında yeterli MON yok. Cüzdanı doldurup tekrar deneyin.')
}

function withHeadroom(gas: bigint): bigint {
  return (gas * GAS_HEADROOM_NUM) / GAS_HEADROOM_DEN
}

function errText(e: unknown): string {
  if (e && typeof e === 'object') {
    const o = e as { details?: string; shortMessage?: string; message?: string }
    return `${o.details ?? ''} ${o.shortMessage ?? ''} ${o.message ?? ''}`.toLowerCase()
  }
  return String(e).toLowerCase()
}
