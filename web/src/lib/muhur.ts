// Mühür çekirdeği: hash zinciri, canlılık kodu ve doğrulama algoritması.
// Tarayıcıda ve Node'da (testler) aynı şekilde çalışır; ağa dokunmaz.
import { concat, keccak256, toHex, type Hex } from 'viem'

export const ZERO_HASH: Hex = `0x${'00'.repeat(32)}`

/** Ham baytların SHA-256 özeti (WebCrypto). */
export async function sha256(data: ArrayBuffer | Uint8Array): Promise<Hex> {
  const view = data instanceof Uint8Array ? data : new Uint8Array(data)
  const digest = await crypto.subtle.digest('SHA-256', view as Uint8Array<ArrayBuffer>)
  return toHex(new Uint8Array(digest))
}

/** Zincir adımı: h_{i+1} = sha256(h_i || chunkHash_i). Kontrattaki rootHash ile aynı tanım. */
export async function chainStep(prev: Hex, chunkHash: Hex): Promise<Hex> {
  const bytes = new Uint8Array(64)
  bytes.set(hexToBytes(prev), 0)
  bytes.set(hexToBytes(chunkHash), 32)
  return sha256(bytes)
}

/** Parça hash'lerinden kök (rootHash) hesaplar. */
export async function rootOf(chunkHashes: Hex[]): Promise<Hex> {
  let h = ZERO_HASH
  for (const c of chunkHashes) h = await chainStep(h, c)
  return h
}

/**
 * Canlılık kodu: blok hash'inden türetilen 4 haneli sayı.
 * Blok üretilmeden önce bilinemez; doğrulayan taraf bloğun hash'ini RPC'den alıp aynı kodu yeniden hesaplar.
 */
export function challengeCode(blockHash: Hex): string {
  const h = keccak256(concat([blockHash, toHex('muhur')]))
  return (BigInt(h) % 10_000n).toString().padStart(4, '0')
}

/** Kodu okunaklı gösterir: "4729" -> "4 7 2 9". */
export function spaced(code: string): string {
  return code.split('').join(' ')
}

export interface SealRecord {
  index: number
  chunkHash: Hex
  size: number
  challengeBlock: bigint
  /** Mührün yazıldığı blok. */
  blockNumber: bigint
  logIndex: number
}

/** Aynı index için birden fazla olay varsa en erkenini tutar; index'e göre sıralar. */
export function dedupeSeals(seals: SealRecord[]): SealRecord[] {
  const byIndex = new Map<number, SealRecord>()
  for (const s of seals) {
    const cur = byIndex.get(s.index)
    if (!cur || s.blockNumber < cur.blockNumber || (s.blockNumber === cur.blockNumber && s.logIndex < cur.logIndex)) {
      byIndex.set(s.index, s)
    }
  }
  return [...byIndex.values()].sort((a, b) => a.index - b.index)
}

export type SecondStatus = 'ok' | 'mismatch' | 'missing' | 'unverifiable'

export interface SecondResult {
  index: number
  status: SecondStatus
  expected: Hex
  actual?: Hex
  size: number
  blockNumber: bigint
}

export type Verdict = 'intact' | 'tampered' | 'truncated' | 'extended' | 'gap'

export interface VerifyResult {
  verdict: Verdict
  seconds: SecondResult[]
  /** İlk sorunlu saniye (yoksa null). */
  firstBad: number | null
  /** Mühürlü parçaların toplam boyutundan fazla kalan bayt. */
  extraBytes: number
  expectedBytes: number
  fileBytes: number
  /** Closed olayındaki köke karşı kontrol (olay yoksa null). */
  rootOk: boolean | null
  /** Zincirde atlanan index (mühürlenmemiş saniye) varsa ilki. */
  firstGap: number | null
}

/**
 * Dosyayı mühürlerdeki boyutlara göre parçalayıp her parçanın hash'ini zincirdekiyle karşılaştırır.
 * Bir saniyenin uzunluğu değiştirilirse sonraki parçalar da kayar; bu yüzden "ilk sorunlu saniye" esas alınır.
 */
export async function verifyBytes(
  bytes: Uint8Array,
  sealsIn: SealRecord[],
  expectedRoot?: Hex | null,
  expectedCount?: number | null,
): Promise<VerifyResult> {
  const seals = dedupeSeals(sealsIn)
  const seconds: SecondResult[] = []
  let offset = 0
  let firstGap: number | null = null
  let aligned = true

  for (let k = 0; k < seals.length; k++) {
    const s = seals[k]
    if (s.index !== k && firstGap === null) {
      firstGap = k
      aligned = false
    }
    if (!aligned) {
      seconds.push({ index: s.index, status: 'unverifiable', expected: s.chunkHash, size: s.size, blockNumber: s.blockNumber })
      continue
    }
    if (offset + s.size > bytes.length) {
      seconds.push({ index: s.index, status: 'missing', expected: s.chunkHash, size: s.size, blockNumber: s.blockNumber })
      offset += s.size
      continue
    }
    const actual = await sha256(bytes.subarray(offset, offset + s.size))
    seconds.push({
      index: s.index,
      status: actual === s.chunkHash ? 'ok' : 'mismatch',
      expected: s.chunkHash,
      actual,
      size: s.size,
      blockNumber: s.blockNumber,
    })
    offset += s.size
  }

  const expectedBytes = seals.reduce((n, s) => n + s.size, 0)
  const extraBytes = Math.max(0, bytes.length - expectedBytes)
  const firstBadEntry = seconds.find((r) => r.status !== 'ok')
  const firstBad = firstBadEntry ? firstBadEntry.index : null

  let rootOk: boolean | null = null
  if (expectedRoot && aligned && seconds.every((r) => r.status === 'ok')) {
    rootOk = (await rootOf(seconds.map((r) => r.actual as Hex))) === expectedRoot
  } else if (expectedRoot) {
    rootOk = false
  }
  if (expectedCount != null && expectedCount !== seals.length && firstGap === null) {
    firstGap = Math.min(expectedCount, seals.length)
  }

  let verdict: Verdict = 'intact'
  if (firstGap !== null) verdict = 'gap'
  else if (seconds.some((r) => r.status === 'mismatch')) verdict = 'tampered'
  else if (seconds.some((r) => r.status === 'missing')) verdict = 'truncated'
  else if (extraBytes > 0) verdict = 'extended'
  else if (rootOk === false) verdict = 'tampered'

  return { verdict, seconds, firstBad, extraBytes, expectedBytes, fileBytes: bytes.length, rootOk, firstGap }
}

export interface ChallengeWindow {
  challengeBlock: bigint
  /** Kodun ekranda olduğu ilk ve son saniye. */
  fromIndex: number
  toIndex: number
  /** Kodun ekranda olduğu ilk saniyenin mühürlendiği blok. */
  firstSealBlock: bigint
  /** Bu saniyelerin en geç mühürlendiği blok. */
  lastSealBlock: bigint
  /** Dar pencere (blok): kod bloğu -> ilk saniyenin mühür bloğu. */
  firstWindowBlocks: bigint
  /** Geniş pencere (blok): kod bloğu -> son mühür bloğu. */
  windowBlocks: bigint
}

/** Mühürleri canlılık koduna göre gruplar; her kod için zaman penceresini çıkarır. */
export function challengeWindows(sealsIn: SealRecord[]): ChallengeWindow[] {
  const seals = dedupeSeals(sealsIn)
  const out: ChallengeWindow[] = []
  for (const s of seals) {
    if (s.challengeBlock === 0n) continue
    const last = out[out.length - 1]
    if (last && last.challengeBlock === s.challengeBlock) {
      last.toIndex = s.index
      if (s.blockNumber > last.lastSealBlock) last.lastSealBlock = s.blockNumber
      last.windowBlocks = last.lastSealBlock - last.challengeBlock
    } else {
      out.push({
        challengeBlock: s.challengeBlock,
        fromIndex: s.index,
        toIndex: s.index,
        firstSealBlock: s.blockNumber,
        lastSealBlock: s.blockNumber,
        firstWindowBlocks: s.blockNumber - s.challengeBlock,
        windowBlocks: s.blockNumber - s.challengeBlock,
      })
    }
  }
  return out
}

/** Rastgele 32 baytlık oturum kimliği. */
export function newSessionId(): Hex {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return toHex(b)
}

function hexToBytes(hex: Hex): Uint8Array {
  const s = hex.slice(2)
  const out = new Uint8Array(s.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16)
  return out
}

/**
 * Plaka/seri no normalleştirme: büyük harf, yalnızca A-Z ve 0-9.
 * "34 abc 123" ve "34-ABC-123" aynı varlık sayılır.
 */
export function normalizeAsset(label: string): string {
  const map: Record<string, string> = { Ç: 'C', Ğ: 'G', İ: 'I', I: 'I', Ö: 'O', Ş: 'S', Ü: 'U', ı: 'I', i: 'I' }
  return label
    .replace(/[ÇĞİÖŞÜıi]/g, (c) => map[c] ?? c)
    .toUpperCase()
    .replace(/[ÇĞÖŞÜ]/g, (c) => map[c] ?? c)
    .replace(/[^A-Z0-9]/g, '')
}

/** Zincirdeki varlık özeti. Boş etiket için sıfır özet. Plaka metni zincire yazılmaz, yalnızca özeti. */
export function assetRefOf(label: string): Hex {
  const n = normalizeAsset(label)
  return n ? keccak256(toHex(`muhur:asset:${n}`)) : ZERO_HASH
}

/** Bir linkten ya da metinden oturum kimliğini (0x + 64 hex) çıkarır. */
export function extractSid(text: string): Hex | null {
  const m = text.match(/0x[0-9a-fA-F]{64}/)
  return m ? (m[0].toLowerCase() as Hex) : null
}
