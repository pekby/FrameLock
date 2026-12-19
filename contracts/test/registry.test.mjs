// MuhurRegistry testleri: yerel (ganache) zincirde, solc çıktısıyla.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ganache from 'ganache'
import { createTestClient, createWalletClient, createPublicClient, custom, keccak256, toHex, parseEventLogs } from 'viem'
import { foundry } from 'viem/chains'

const { abi, bytecode } = JSON.parse(readFileSync(new URL('../out/MuhurRegistry.json', import.meta.url)))
const provider = ganache.provider({ logging: { quiet: true }, chain: { chainId: foundry.id, hardfork: 'shanghai' }, wallet: { totalAccounts: 2 } })
const transport = custom(provider)
const pub = createPublicClient({ chain: foundry, transport })
let alice, bob, address

const sid = keccak256(toHex('oturum-1'))
const h = (s) => keccak256(toHex(s))

async function send(from, functionName, args) {
  const wallet = createWalletClient({ account: from, chain: foundry, transport })
  const hash = await wallet.writeContract({ address, abi, functionName, args, gas: 200_000n })
  return pub.waitForTransactionReceipt({ hash })
}

before(async () => {
  ;[alice, bob] = await createWalletClient({ chain: foundry, transport }).getAddresses()
  const wallet = createWalletClient({ account: alice, chain: foundry, transport })
  const hash = await wallet.deployContract({ abi, bytecode, gas: 2_000_000n })
  address = (await pub.waitForTransactionReceipt({ hash })).contractAddress
})

test('open: oturumu açar ve Opened yayar', async () => {
  const r = await send(alice, 'open', [sid, 'video/webm'])
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Opened' })
  assert.equal(ev.args.sid, sid)
  assert.equal(ev.args.owner.toLowerCase(), alice.toLowerCase())
  assert.equal(ev.args.mimeType, 'video/webm')
})

test('open: aynı oturum ikinci kez açılamaz', async () => {
  const r = await send(bob, 'open', [sid, 'video/webm'])
  assert.equal(r.status, 'reverted')
})

test('seal: sahibi mühürleyebilir, olay alanları doğru', async () => {
  const r = await send(alice, 'seal', [sid, 0, h('parca-0'), 123456, 42n])
  assert.equal(r.status, 'success')
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Sealed' })
  assert.equal(ev.args.index, 0)
  assert.equal(ev.args.chunkHash, h('parca-0'))
  assert.equal(ev.args.size, 123456)
  assert.equal(ev.args.challengeBlock, 42n)
  console.log(`  seal gaz kullanımı: ${r.gasUsed}`)
})

test('seal: sahip olmayan mühürleyemez', async () => {
  const r = await send(bob, 'seal', [sid, 1, h('sahte'), 1, 0n])
  assert.equal(r.status, 'reverted')
})

test('close: kapatır; sonrasında seal ve close reddedilir', async () => {
  await send(alice, 'seal', [sid, 1, h('parca-1'), 999, 0n])
  const r = await send(alice, 'close', [sid, 2, h('kok')])
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Closed' })
  assert.equal(ev.args.count, 2)
  assert.equal(ev.args.rootHash, h('kok'))
  assert.equal((await send(alice, 'seal', [sid, 2, h('gec'), 1, 0n])).status, 'reverted')
  assert.equal((await send(alice, 'close', [sid, 2, h('kok')])).status, 'reverted')
})

test('seal: açılmamış oturuma mühür reddedilir', async () => {
  const r = await send(alice, 'seal', [h('yok'), 0, h('x'), 1, 0n])
  assert.equal(r.status, 'reverted')
})
