// Deploy cüzdanının anahtarı: önce PRIVATE_KEY ortam değişkeni, yoksa yereldeki .env.deployer dosyası.
// .env.deployer git'e girmez (.gitignore: .env.*). Yalnızca testnet içindir.
import { existsSync, readFileSync } from 'node:fs'

export const KEY_FILE = new URL('../.env.deployer', import.meta.url)

export function loadKey() {
  const fromEnv = process.env.PRIVATE_KEY?.trim()
  if (fromEnv) return fromEnv
  if (existsSync(KEY_FILE)) {
    const m = readFileSync(KEY_FILE, 'utf8').match(/PRIVATE_KEY=(0x[0-9a-fA-F]{64})/)
    if (m) return m[1]
  }
  return null
}
