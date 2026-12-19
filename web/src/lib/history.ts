// Bu cihazda yapılan son kayıtlar (yalnızca kolaylık için; kaynak zincirdir).
import type { Hex } from 'viem'

export interface RecentSession {
  sid: Hex
  kind: 'teslim' | 'iade'
  asset: string
  at: number
}

const KEY = 'muhur.recent.v1'

export function listRecent(): RecentSession[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as RecentSession[]
  } catch {
    return []
  }
}

export function saveRecent(s: RecentSession) {
  try {
    const list = [s, ...listRecent().filter((x) => x.sid !== s.sid)].slice(0, 20)
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* depolama kapalıysa sessizce geç */
  }
}
