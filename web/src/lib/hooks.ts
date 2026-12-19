import { useEffect, useRef, useState } from 'react'
import type { Hex } from 'viem'
import { POLL_MS, publicClient } from './chain'

export interface LiveBlock {
  number: bigint
  hash: Hex
  timestamp: bigint
  /** Bloğu ilk gördüğümüz an (performance.now). */
  seenAt: number
}

/**
 * Son Monad bloğunu canlı izler ve son ~10 saniyedeki blok hızını ölçer.
 * Aynı anda tek istek uçuşta olur (RPC'yi boğmamak için).
 */
export function useLatestBlock(enabled = true) {
  const [block, setBlock] = useState<LiveBlock | null>(null)
  const [blocksPerSec, setBlocksPerSec] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<LiveBlock | null>(null)
  const history = useRef<{ n: bigint; t: number }[]>([])

  useEffect(() => {
    if (!enabled) return
    let stop = false
    let inFlight = false
    const tick = async () => {
      if (inFlight || stop) return
      inFlight = true
      try {
        const b = await publicClient.getBlock({ blockTag: 'latest' })
        if (stop || b.number == null || b.hash == null) return
        if (!ref.current || b.number > ref.current.number) {
          const now = performance.now()
          const lb: LiveBlock = { number: b.number, hash: b.hash, timestamp: b.timestamp, seenAt: now }
          ref.current = lb
          setBlock(lb)
          const h = history.current
          h.push({ n: b.number, t: now })
          while (h.length > 2 && now - h[0].t > 10_000) h.shift()
          if (h.length >= 2) {
            const dt = (h[h.length - 1].t - h[0].t) / 1000
            if (dt > 1) setBlocksPerSec(Number(h[h.length - 1].n - h[0].n) / dt)
          }
        }
        setError(null)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      } finally {
        inFlight = false
      }
    }
    tick()
    const id = setInterval(tick, POLL_MS)
    return () => {
      stop = true
      clearInterval(id)
    }
  }, [enabled])

  return { block, blockRef: ref, blocksPerSec, error }
}
