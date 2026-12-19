// $ node --import ../../testing/resolve.ts %f

import { type TestContext, test } from 'node:test'
// @ts-expect-error
import { testCatalog } from '../../testing/utils.ts'
import type { Runtime } from '../runtime.js'
import { commitLocale, defaultCollection, loadLocale, loadLocaleSync, registerLoaders } from './index.js'
import { loadCatalogs } from './pure.js'
import { loadLocales, runWithLocale } from './server.js'

const loaderFunc = () => testCatalog

test('Loading', async t => {
    const collection: Runtime[] = []
    const getRT = registerLoaders('main', loaderFunc, 1, defaultCollection(collection))
    loadLocaleSync('en')
    t.assert.notEqual(collection[0], null) // setCatalogs was called
    const rt = getRT()
    t.assert.equal(rt.l, 'en')
    const cPure = await loadCatalogs('en', [0], loaderFunc)
    t.assert.equal(cPure[0]!.c[0], 'Hello')
})

test('Only replaces runtimes whose committed locale or catalog changes', async (t: TestContext) => {
    const collection = defaultCollection([])
    const writes: number[] = []
    const secondCatalog = { c: ['Second'] }
    let firstCatalog = { c: ['First'] }
    const getRuntime = registerLoaders('selective-commit', id => (id === 0 ? firstCatalog : secondCatalog), 2, {
        get: collection.get,
        set: (id, runtime) => {
            writes.push(id)
            collection.set(id, runtime)
        },
    })

    await loadLocale('en')
    const en = [getRuntime(0), getRuntime(1)]
    writes.length = 0

    await loadLocale('en')
    t.assert.strictEqual(getRuntime(0), en[0])
    t.assert.strictEqual(getRuntime(1), en[1])
    t.assert.deepStrictEqual(writes, [])

    loadLocaleSync('de')
    const de = [getRuntime(0), getRuntime(1)]
    t.assert.notStrictEqual(de[0], en[0])
    t.assert.notStrictEqual(de[1], en[1])
    t.assert.strictEqual(getRuntime(0).l, 'de')
    t.assert.deepStrictEqual(writes, [0, 1])
    writes.length = 0

    firstCatalog = { c: ['Updated'] }
    await loadLocale('de', false)
    t.assert.strictEqual(getRuntime(0), de[0])
    t.assert.strictEqual(getRuntime(0)(0), 'First')
    t.assert.deepStrictEqual(writes, [])

    commitLocale('de')
    const updated = getRuntime(0)
    t.assert.notStrictEqual(updated, de[0])
    t.assert.strictEqual(updated(0), 'Updated')
    t.assert.strictEqual(getRuntime(1), de[1])
    t.assert.deepStrictEqual(writes, [0])

    commitLocale('de')
    t.assert.strictEqual(getRuntime(0), updated)
    t.assert.deepStrictEqual(writes, [0])
})

test('Loading server side', async t => {
    const getRT = await loadLocales('main', 1, _ => testCatalog, ['en'])
    const txt = await runWithLocale('en', () => {
        return getRT()(1, ['server user'])
    })
    t.assert.equal(txt, 'Hello server user!')
})
