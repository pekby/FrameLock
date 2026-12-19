import { describe, expect, it } from 'vitest'
import { toHex, type Hex } from 'viem'
import {
  assetRefOf,
  challengeCode,
  challengeWindows,
  extractSid,
  normalizeAsset,
  rootOf,
  sha256,
  verifyBytes,
  ZERO_HASH,
  type SealRecord,
} from './muhur'

const enc = (s: string) => new TextEncoder().encode(s)

/** Sahte bir "video": n parça, her parça farklı uzunlukta. */
function makeChunks(n: number): Uint8Array[] {
  return Array.from({ length: n }, (_, i) => enc(`parca-${i}-`.repeat(10 + i)))
}

async function sealsFor(chunks: Uint8Array[], challengeEvery = 5): Promise<SealRecord[]> {
  const out: SealRecord[] = []
  for (let i = 0; i < chunks.length; i++) {
    out.push({
      index: i,
      chunkHash: await sha256(chunks[i]),
      size: chunks[i].length,
      challengeBlock: BigInt(1000 + Math.floor(i / challengeEvery) * 20),
      blockNumber: BigInt(1003 + i * 3),
      logIndex: 0,
    })
  }
  return out
}

function join(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const out = new Uint8Array(total)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

describe('sha256', () => {
  it('bilinen test vektörü', async () => {
    expect(await sha256(enc('abc'))).toBe('0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('challengeCode', () => {
  it('4 haneli ve deterministik', () => {
    const h = toHex(new Uint8Array(32).fill(7))
    const a = challengeCode(h)
    expect(a).toMatch(/^\d{4}$/)
    expect(challengeCode(h)).toBe(a)
  })
  it('farklı bloklar farklı kod üretir (genelde)', () => {
    const codes = new Set(Array.from({ length: 50 }, (_, i) => challengeCode(toHex(new Uint8Array(32).fill(i)))))
    expect(codes.size).toBeGreaterThan(45)
  })
})

describe('verifyBytes', () => {
  it('bozulmamış dosya: hepsi yeşil, kök doğru', async () => {
    const chunks = makeChunks(8)
    const seals = await sealsFor(chunks)
    const root = await rootOf(seals.map((s) => s.chunkHash))
    const r = await verifyBytes(join(chunks), seals, root, 8)
    expect(r.verdict).toBe('intact')
    expect(r.firstBad).toBeNull()
    expect(r.rootOk).toBe(true)
    expect(r.seconds.every((s) => s.status === 'ok')).toBe(true)
  })

  it('aynı uzunlukta içerik değişikliği: tam o saniye kırmızı, diğerleri yeşil', async () => {
    const chunks = makeChunks(8)
    const seals = await sealsFor(chunks)
    const tampered = chunks.map((c) => c.slice())
    tampered[5][3] ^= 0xff
    const r = await verifyBytes(join(tampered), seals)
    expect(r.verdict).toBe('tampered')
    expect(r.firstBad).toBe(5)
    expect(r.seconds.filter((s) => s.status !== 'ok').map((s) => s.index)).toEqual([5])
  })

  it('uzunluk değiştiren düzenleme: o saniyeden itibaren uyuşmaz', async () => {
    const chunks = makeChunks(8)
    const seals = await sealsFor(chunks)
    const edited = [...chunks.slice(0, 3), chunks[3].slice(0, 10), ...chunks.slice(4)]
    const r = await verifyBytes(join(edited), seals)
    expect(r.verdict).toBe('tampered')
    expect(r.firstBad).toBe(3)
    expect(r.seconds.slice(0, 3).every((s) => s.status === 'ok')).toBe(true)
  })

  it('sonu kesilmiş dosya: truncated', async () => {
    const chunks = makeChunks(8)
    const seals = await sealsFor(chunks)
    const r = await verifyBytes(join(chunks.slice(0, 6)), seals)
    expect(r.verdict).toBe('truncated')
    expect(r.firstBad).toBe(6)
  })

  it('sona veri eklenmiş dosya: extended', async () => {
    const chunks = makeChunks(4)
    const seals = await sealsFor(chunks)
    const r = await verifyBytes(join([...chunks, enc('ek')]), seals)
    expect(r.verdict).toBe('extended')
    expect(r.extraBytes).toBe(2)
  })

  it('yanlış kök: tampered', async () => {
    const chunks = makeChunks(4)
    const seals = await sealsFor(chunks)
    const r = await verifyBytes(join(chunks), seals, ZERO_HASH)
    expect(r.verdict).toBe('tampered')
    expect(r.rootOk).toBe(false)
  })

  it('mühürlenmemiş saniye (index boşluğu): gap, sonrası doğrulanamaz', async () => {
    const chunks = makeChunks(6)
    const seals = (await sealsFor(chunks)).filter((s) => s.index !== 2)
    const r = await verifyBytes(join(chunks), seals)
    expect(r.verdict).toBe('gap')
    expect(r.firstGap).toBe(2)
    expect(r.seconds.slice(2).every((s) => s.status === 'unverifiable')).toBe(true)
  })

  it('aynı index için tekrar eden olaylarda en erkeni esas alınır', async () => {
    const chunks = makeChunks(3)
    const seals = await sealsFor(chunks)
    const dup: SealRecord = { ...seals[1], chunkHash: ZERO_HASH as Hex, blockNumber: seals[1].blockNumber + 50n }
    const r = await verifyBytes(join(chunks), [...seals, dup])
    expect(r.verdict).toBe('intact')
  })
})

describe('challengeWindows', () => {
  it('her kod için saniye aralığı ve blok penceresi', async () => {
    const seals = await sealsFor(makeChunks(12), 5)
    const w = challengeWindows(seals)
    expect(w.map((x) => [x.fromIndex, x.toIndex])).toEqual([
      [0, 4],
      [5, 9],
      [10, 11],
    ])
    expect(w[0].challengeBlock).toBe(1000n)
    expect(w[0].lastSealBlock).toBe(1003n + 4n * 3n)
    expect(w[0].windowBlocks).toBe(15n)
    expect(w[0].firstSealBlock).toBe(1003n)
    expect(w[0].firstWindowBlocks).toBe(3n)
  })
})

describe('varlık özeti', () => {
  it('plaka yazımları aynı özete gider', () => {
    expect(normalizeAsset(' 34 abc 123 ')).toBe('34ABC123')
    expect(normalizeAsset('34-AbC-123')).toBe('34ABC123')
    expect(normalizeAsset('06 şğı 9')).toBe('06SGI9')
    expect(assetRefOf('34 abc 123')).toBe(assetRefOf('34ABC123'))
    expect(assetRefOf('34ABC123')).not.toBe(assetRefOf('34ABC124'))
  })
  it('boş etiket sıfır özettir', () => {
    expect(assetRefOf('  - ')).toBe(ZERO_HASH)
  })
  it('linkten oturum kimliği çıkarılır', () => {
    const sid = `0x${'Ab'.repeat(32)}`
    expect(extractSid(`https://x.app/#/v/${sid}?a=34ABC123`)).toBe(sid.toLowerCase())
    expect(extractSid('bozuk')).toBeNull()
  })
})
