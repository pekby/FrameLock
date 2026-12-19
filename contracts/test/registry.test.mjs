// MuhurRegistry testleri: yerel (ganache) zincirde, solc çıktısıyla.
import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ganache from 'ganache'
import { createWalletClient, createPublicClient, custom, keccak256, toHex, parseEventLogs, zeroHash, zeroAddress } from 'viem'
import { foundry } from 'viem/chains'

const { abi, bytecode } = JSON.parse(readFileSync(new URL('../out/MuhurRegistry.json', import.meta.url)))
const provider = ganache.provider({ logging: { quiet: true }, chain: { chainId: foundry.id, hardfork: 'shanghai' }, wallet: { totalAccounts: 3 } })
const transport = custom(provider)
const pub = createPublicClient({ chain: foundry, transport })
let alice, bob, carol, address

const h = (s) => keccak256(toHex(s))
const TESLIM = 0
const IADE = 1
const plaka = h('muhur:asset:34ABC123')
const baska = h('muhur:asset:06XYZ99')
const teslim = h('teslim-1')
const iade = h('iade-1')

async function send(from, functionName, args) {
  const wallet = createWalletClient({ account: from, chain: foundry, transport })
  const hash = await wallet.writeContract({ address, abi, functionName, args, gas: 300_000n })
  return pub.waitForTransactionReceipt({ hash })
}

async function session(sid) {
  const [owner, kind, closed, count, openBlock, ackBy, closeBlock, assetRef, pair, root] = await pub.readContract({
    address,
    abi,
    functionName: 'sessions',
    args: [sid],
  })
  return { owner, kind, closed, count, openBlock, ackBy, closeBlock, assetRef, pair, root }
}

const ok = (r) => assert.equal(r.status, 'success')
const reverts = (r) => assert.equal(r.status, 'reverted')

before(async () => {
  ;[alice, bob, carol] = await createWalletClient({ chain: foundry, transport }).getAddresses()
  const wallet = createWalletClient({ account: alice, chain: foundry, transport })
  const hash = await wallet.deployContract({ abi, bytecode, gas: 3_000_000n })
  address = (await pub.waitForTransactionReceipt({ hash })).contractAddress
})

test('open (teslim): Opened yayar, durumu yazar', async () => {
  const r = await send(alice, 'open', [teslim, TESLIM, plaka, zeroHash, 'video/webm'])
  ok(r)
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Opened' })
  assert.equal(ev.args.sid, teslim)
  assert.equal(ev.args.owner.toLowerCase(), alice.toLowerCase())
  assert.equal(ev.args.assetRef, plaka)
  assert.equal(ev.args.kind, TESLIM)
  assert.equal(ev.args.mimeType, 'video/webm')
  const s = await session(teslim)
  assert.equal(s.kind, TESLIM)
  assert.equal(s.closed, false)
  assert.equal(BigInt(s.openBlock), r.blockNumber)
  assert.equal(s.assetRef, plaka)
  console.log(`  open (teslim) gaz: ${r.gasUsed}`)
})

test('open: aynı oturum ikinci kez açılamaz', async () => {
  reverts(await send(bob, 'open', [teslim, TESLIM, plaka, zeroHash, 'video/webm']))
})

test('open: teslim başka oturuma bağlanamaz, bilinmeyen tür reddedilir', async () => {
  reverts(await send(alice, 'open', [h('x1'), TESLIM, plaka, teslim, 'video/webm']))
  reverts(await send(alice, 'open', [h('x2'), 2, plaka, zeroHash, 'video/webm']))
})

test('seal: sahibi mühürleyebilir, olay alanları doğru; başkası mühürleyemez', async () => {
  const r = await send(alice, 'seal', [teslim, 0, h('parca-0'), 123456, 42n])
  ok(r)
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Sealed' })
  assert.equal(ev.args.index, 0)
  assert.equal(ev.args.chunkHash, h('parca-0'))
  assert.equal(ev.args.size, 123456)
  assert.equal(ev.args.challengeBlock, 42n)
  console.log(`  seal gaz: ${r.gasUsed}`)
  reverts(await send(bob, 'seal', [teslim, 1, h('sahte'), 1, 0n]))
})

test('iade: teslim kapanmadan açılamaz; onay kapanmadan verilemez', async () => {
  reverts(await send(bob, 'open', [iade, IADE, plaka, teslim, 'video/webm']))
  reverts(await send(bob, 'acknowledge', [teslim, h('kok')]))
})

test('close: durumu yazar; sonrasında seal ve close reddedilir', async () => {
  ok(await send(alice, 'seal', [teslim, 1, h('parca-1'), 999, 0n]))
  const r = await send(alice, 'close', [teslim, 2, h('kok')])
  ok(r)
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Closed' })
  assert.equal(ev.args.count, 2)
  assert.equal(ev.args.rootHash, h('kok'))
  const s = await session(teslim)
  assert.equal(s.closed, true)
  assert.equal(s.count, 2)
  assert.equal(s.root, h('kok'))
  assert.equal(BigInt(s.closeBlock), r.blockNumber)
  reverts(await send(alice, 'seal', [teslim, 2, h('gec'), 1, 0n]))
  reverts(await send(alice, 'close', [teslim, 2, h('kok')]))
})

test('acknowledge: sahip onaylayamaz, yanlış kök reddedilir, karşı taraf bir kez onaylar', async () => {
  reverts(await send(alice, 'acknowledge', [teslim, h('kok')]))
  reverts(await send(bob, 'acknowledge', [teslim, h('baska-kok')]))
  const r = await send(bob, 'acknowledge', [teslim, h('kok')])
  ok(r)
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Acknowledged' })
  assert.equal(ev.args.by.toLowerCase(), bob.toLowerCase())
  assert.equal((await session(teslim)).ackBy.toLowerCase(), bob.toLowerCase())
  reverts(await send(carol, 'acknowledge', [teslim, h('kok')]))
  console.log(`  acknowledge gaz: ${r.gasUsed}`)
})

test('iade: farklı varlığa ya da olmayan oturuma bağlanamaz', async () => {
  reverts(await send(bob, 'open', [iade, IADE, baska, teslim, 'video/webm']))
  reverts(await send(bob, 'open', [iade, IADE, plaka, h('yok'), 'video/webm']))
})

test('iade: kapanmış teslime bağlanır, eşleşme iki yönde yazılır; ikinci iade reddedilir', async () => {
  const r = await send(bob, 'open', [iade, IADE, plaka, teslim, 'video/webm'])
  ok(r)
  const [ev] = parseEventLogs({ abi, logs: r.logs, eventName: 'Opened' })
  assert.equal(ev.args.kind, IADE)
  assert.equal(ev.args.pair, teslim)
  assert.equal((await session(iade)).pair, teslim)
  assert.equal((await session(teslim)).pair, iade)
  assert.equal((await session(iade)).ackBy, zeroAddress)
  console.log(`  open (iade) gaz: ${r.gasUsed}`)
  reverts(await send(carol, 'open', [h('iade-2'), IADE, plaka, teslim, 'video/webm']))
})

test('iade: bir iade oturumuna iade bağlanamaz', async () => {
  ok(await send(bob, 'close', [iade, 1, h('kok-iade')]))
  reverts(await send(carol, 'open', [h('iade-3'), IADE, plaka, iade, 'video/webm']))
})

test('seal: açılmamış oturuma mühür reddedilir', async () => {
  reverts(await send(alice, 'seal', [h('yok'), 0, h('x'), 1, 0n]))
})
