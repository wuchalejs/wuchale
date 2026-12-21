// $ node --import ../testing/resolve.ts %f

import { mkdir, mkdtemp, open, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type TestContext, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { defaultFS } from './fs.js'

async function tempDir(t: TestContext) {
    const dir = await mkdtemp(join(tmpdir(), 'wuchale-fs-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    return dir
}

test('Parallel writes to one file end with the latest content', async (t: TestContext) => {
    const dir = await tempDir(t)
    const file = join(dir, 'es.po')
    await Promise.all(
        Array.from({ length: 50 }, async (_, i) => {
            await sleep(i % 5)
            await defaultFS.write(file, `early ${i}`)
        }),
    )
    await Promise.all(Array.from({ length: 50 }, (_, i) => defaultFS.write(file, `late ${i}`)))
    t.assert.strictEqual(await readFile(file, 'utf-8'), 'late 49')
    t.assert.deepStrictEqual(await readdir(dir), ['es.po'])
})

test('A write during another one is saved when it resolves', async (t: TestContext) => {
    const file = join(await tempDir(t), 'es.po')
    const first = defaultFS.write(file, 'first')
    await sleep(0)
    await defaultFS.write(file, 'second')
    t.assert.strictEqual(await readFile(file, 'utf-8'), 'second')
    await first
})

test('A file that is open for a moment is still replaced atomically', async (t: TestContext) => {
    const dir = await tempDir(t)
    const file = join(dir, 'es.po')
    await writeFile(file, 'old')
    const { ino } = await stat(file, { bigint: true })
    const held = await open(file, 'r')
    const written = defaultFS.write(file, 'new')
    await sleep(60)
    await held.close()
    await written
    t.assert.strictEqual(await readFile(file, 'utf-8'), 'new')
    t.assert.notStrictEqual((await stat(file, { bigint: true })).ino, ino)
    t.assert.deepStrictEqual(await readdir(dir), ['es.po'])
})

test('A file that stays open is still written', async (t: TestContext) => {
    const dir = await tempDir(t)
    const file = join(dir, 'es.po')
    await writeFile(file, 'old')
    const held = await open(file, 'r')
    try {
        await defaultFS.write(file, 'new')
    } finally {
        await held.close()
    }
    t.assert.strictEqual(await readFile(file, 'utf-8'), 'new')
    t.assert.deepStrictEqual(await readdir(dir), ['es.po'])
})

test('A failed write names the file, leaves no temp file and does not block the next one', async (t: TestContext) => {
    const dir = await tempDir(t)
    const file = join(dir, 'es.po')
    await mkdir(file)
    await t.assert.rejects(async () => defaultFS.write(file, 'new'), /Could not write .*es\.po/)
    t.assert.deepStrictEqual(await readdir(dir), ['es.po'])
    await rm(file, { recursive: true })
    await defaultFS.write(file, 'new')
    t.assert.strictEqual(await readFile(file, 'utf-8'), 'new')
})
