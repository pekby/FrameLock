// MuhurRegistry.sol'u solc-js ile derler; ABI + bytecode'u out/ altına,
// ABI'yi ayrıca web/src/lib/registryAbi.ts dosyasına yazar (tek kaynak).
import solc from 'solc'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'src/MuhurRegistry.sol'), 'utf8')

const input = {
  language: 'Solidity',
  sources: { 'MuhurRegistry.sol': { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 10_000 },
    evmVersion: 'shanghai',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
}

const output = JSON.parse(solc.compile(JSON.stringify(input)))
const errors = (output.errors ?? []).filter((e) => e.severity === 'error')
for (const e of output.errors ?? []) console.error(e.formattedMessage)
if (errors.length) process.exit(1)

const c = output.contracts['MuhurRegistry.sol'].MuhurRegistry
const artifact = { abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }
mkdirSync(join(root, 'out'), { recursive: true })
writeFileSync(join(root, 'out/MuhurRegistry.json'), JSON.stringify(artifact, null, 2))

const webAbi = join(root, '../web/src/lib/registryAbi.ts')
mkdirSync(dirname(webAbi), { recursive: true })
writeFileSync(
  webAbi,
  `// Otomatik üretildi: contracts/scripts/compile.mjs — elle düzenlemeyin.\nexport const registryAbi = ${JSON.stringify(c.abi, null, 2)} as const\n`,
)
console.log(`Derlendi (solc ${solc.version()}): bytecode ${(artifact.bytecode.length - 2) / 2} bayt`)
