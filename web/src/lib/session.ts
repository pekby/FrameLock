// Zincirdeki oturum durumunu okur: kontrat depolaması (tür, plaka özeti, eşleşme, onay) ve
// Sealed olayları (saniye mühürleri). Doğrulama, onay ve karşılaştırma sayfaları bunu paylaşır.
import { useEffect, useState } from 'react'
import { BaseError, ContractFunctionRevertedError, zeroAddress, zeroHash, type Address, type Hex } from 'viem'
import { LOG_RANGE, publicClient, REGISTRY, SealedEvent } from './chain'
import { challengeCode, challengeWindows, type ChallengeWindow, type SealRecord } from './muhur'
import { registryAbi } from './registryAbi'

export const KIND_TESLIM = 0
export const KIND_IADE = 1
export type KindName = 'teslim' | 'iade'
export const kindNum = (k: KindName) => (k === 'iade' ? KIND_IADE : KIND_TESLIM)
export const KIND_LABEL: Record<number, string> = { [KIND_TESLIM]: 'Teslim', [KIND_IADE]: 'İade' }

export interface OnChainSession {
  sid: Hex
  owner: Address
  kind: number
  closed: boolean
  count: number
  openBlock: bigint
  ackBy: Address | null
  closeBlock: bigint | null
  assetRef: Hex
  pair: Hex | null
  root: Hex | null
}

export interface WindowWithCode extends ChallengeWindow {
  code: string | null
}

/** Bu sekmede kaydedilen dosyalar: karşılaştırma ve doğrulama sayfası bunları otomatik yükler. */
export const recordedFiles = new Map<string, File>()

export async function readSession(sid: Hex): Promise<OnChainSession | null> {
  if (!REGISTRY) throw new Error('Kontrat adresi tanımlı değil.')
  const [owner, kind, closed, count, openBlock, ackBy, closeBlock, assetRef, pair, root] = await publicClient.readContract({
    address: REGISTRY,
    abi: registryAbi,
    functionName: 'sessions',
    args: [sid],
  })
  if (owner === zeroAddress) return null
  return {
    sid,
    owner,
    kind: Number(kind),
    closed,
    count: Number(count),
    openBlock: BigInt(openBlock),
    ackBy: ackBy === zeroAddress ? null : ackBy,
    closeBlock: closed ? BigInt(closeBlock) : null,
    assetRef,
    pair: pair === zeroHash ? null : pair,
    root: closed ? root : null,
  }
}

/** Oturumun Sealed olaylarını açılış–kapanış blok aralığından okur (sid konusu ile süzülmüş). */
export async function fetchSeals(info: OnChainSession, onProgress?: (p: number) => void): Promise<SealRecord[]> {
  if (!REGISTRY) throw new Error('Kontrat adresi tanımlı değil.')
  const from = info.openBlock
  const to = info.closeBlock ?? (await publicClient.getBlockNumber())
  const total = Number(to - from + 1n)
  const seals: SealRecord[] = []
  let range = LOG_RANGE
  for (let start = from; start <= to; ) {
    const end = start + range - 1n > to ? to : start + range - 1n
    try {
      const logs = await publicClient.getLogs({
        address: REGISTRY,
        event: SealedEvent,
        args: { sid: info.sid },
        fromBlock: start,
        toBlock: end,
      })
      for (const l of logs) {
        seals.push({
          index: Number(l.args.index),
          chunkHash: l.args.chunkHash as Hex,
          size: Number(l.args.size),
          challengeBlock: l.args.challengeBlock as bigint,
          blockNumber: l.blockNumber,
          logIndex: l.logIndex,
        })
      }
      onProgress?.(Number(end - from + 1n) / total)
      start = end + 1n
    } catch (e) {
      // Sağlayıcı blok aralığını daha dar tutuyorsa aralığı yarıya indir.
      const msg = String((e as Error)?.message ?? e).toLowerCase()
      if (range > 10n && (msg.includes('range') || msg.includes('limit') || msg.includes('too many'))) {
        range = range / 2n
        continue
      }
      throw e
    }
  }
  return seals
}

async function windowsWithCodes(seals: SealRecord[]): Promise<WindowWithCode[]> {
  return Promise.all(
    challengeWindows(seals).map(async (w) => {
      try {
        const b = await publicClient.getBlock({ blockNumber: w.challengeBlock })
        return { ...w, code: b.hash ? challengeCode(b.hash) : null }
      } catch {
        return { ...w, code: null }
      }
    }),
  )
}

export interface SessionState {
  info: OnChainSession | null
  seals: SealRecord[] | null
  windows: WindowWithCode[]
  progress: number
  error: string | null
  notFound: boolean
}

/**
 * Oturumu okur; kapanana kadar ve onay/eşleşme gelene kadar depolamayı 1,5 sn'de bir yoklar.
 * Mühürler oturum kapanınca bir kez okunur.
 */
export function useSession(sid: Hex | null): SessionState {
  const [state, setState] = useState<SessionState>({ info: null, seals: null, windows: [], progress: 0, error: null, notFound: false })

  useEffect(() => {
    if (!sid) return
    let cancelled = false
    let timer: number | null = null
    let sealsLoaded = false
    setState({ info: null, seals: null, windows: [], progress: 0, error: null, notFound: false })

    const tick = async () => {
      try {
        const info = await readSession(sid)
        if (cancelled) return
        if (!info) {
          setState((s) => ({ ...s, notFound: true }))
        } else {
          setState((s) => ({ ...s, info, notFound: false, error: null }))
          if (info.closed && !sealsLoaded) {
            sealsLoaded = true
            const seals = await fetchSeals(info, (p) => !cancelled && setState((s) => ({ ...s, progress: p })))
            if (cancelled) return
            setState((s) => ({ ...s, seals }))
            const windows = await windowsWithCodes(seals)
            if (!cancelled) setState((s) => ({ ...s, windows }))
          }
        }
        const settled = info && info.closed && info.ackBy && (info.kind === KIND_IADE || info.pair)
        if (!settled && !cancelled) timer = window.setTimeout(tick, 1500)
      } catch (e) {
        if (cancelled) return
        setState((s) => ({ ...s, error: e instanceof Error ? e.message : String(e) }))
        timer = window.setTimeout(tick, 3000)
      }
    }
    tick()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [sid])

  return state
}

const REVERT_TR: Record<string, string> = {
  SessionExists: 'Bu oturum zaten açılmış.',
  BadKind: 'Geçersiz kayıt türü.',
  NotHandover: 'Bağlanan kayıt bir teslim kaydı değil ya da bulunamadı.',
  HandoverOpen: 'Teslim kaydı henüz kapanmamış.',
  AssetMismatch: 'Plaka/seri no teslim kaydındakiyle uyuşmuyor.',
  AlreadyReturned: 'Bu teslimin iadesi zaten kaydedilmiş.',
  NotOwner: 'Bu oturuma yalnızca açan cihaz yazabilir.',
  SessionClosed: 'Oturum kapatılmış.',
  NotClosed: 'Kayıt henüz kapanmamış.',
  SelfAck: 'Kaydı yapan cihaz kendi kaydını onaylayamaz; karşı tarafın telefonundan açın.',
  AlreadyAcked: 'Bu kayıt zaten onaylanmış.',
  RootMismatch: 'Kök özet zincirdekiyle uyuşmuyor.',
}

/** Kontrat revert'ünü Türkçe açıklamaya çevirir; tanınmazsa null. */
export function explainRevert(e: unknown): string | null {
  if (e instanceof BaseError) {
    const r = e.walk((x) => x instanceof ContractFunctionRevertedError)
    if (r instanceof ContractFunctionRevertedError) {
      const name = r.data?.errorName
      if (name && REVERT_TR[name]) return REVERT_TR[name]
    }
  }
  const text = String((e as Error)?.message ?? e)
  for (const [name, tr] of Object.entries(REVERT_TR)) if (text.includes(name)) return tr
  return null
}
