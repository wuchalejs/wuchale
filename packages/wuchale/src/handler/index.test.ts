// $ cd .. && node --import ../testing/resolve.ts handler/index.test.ts

import { resolve } from 'node:path'
import { type TestContext, test } from 'node:test'
// @ts-expect-error
import { inMemFS, inMemStorage, regexTransform, trimLines, ts } from '../../testing/utils.ts'
import { defaultArgs } from '../adapter-vanilla/index.js'
import type { Adapter } from '../adapters.js'
import { defaultConfig } from '../config.js'
import { Logger } from '../log.js'
import { newText } from '../text.js'
import { generatedDir } from './files.js'
import { AdapterHandler, getFallbackChains } from './index.js'
import { SharedState } from './state.js'

const defaultLoaderPath = '/loader/template/js'
inMemFS.write(defaultLoaderPath, '')

const adapter: Adapter = {
    ...defaultArgs,
    transform: regexTransform,
    files: '*.js', // filename needs to match
    storage: inMemStorage,
    loaderExts: ['.js'],
    url: { patterns: ['/**'] },
    defaultLoaderPath: defaultLoaderPath,
    addImports: [],
}

async function makeHandler() {
    const storage = await inMemStorage({
        locales: ['en'],
        root: import.meta.dirname,
        sourceLocale: 'en',
        localesDir: 'src/locales',
        fs: inMemFS,
    })

    return await AdapterHandler.create({
        adapter,
        primary: true,
        key: 'test',
        config: defaultConfig,
        mode: 'dev',
        fs: inMemFS,
        root: import.meta.dirname,
        log: new Logger('error'),
        sourceLocale: 'en',
        sharedState: new SharedState(storage, 'test', 'en', true),
        devMode: 'refs',
        modifyInplace: false,
    })
}

const handler = await makeHandler()

test('HMR', async (t: TestContext) => {
    const content = ts`'Hello'\n'/foo/bar#445/34'`
    const expected = trimLines(ts`
        import {getRuntime as _w_load_hmr_, getRuntimeRx as _w_load_rx_hmr_} from "./src/locales/test.loader.js"
        import {updated as _w_updated_} from "wuchale/dev"
        const [_w_load_, _w_load_rx_] = _w_updated_(_w_load_hmr_, _w_load_rx_hmr_, {"en":[[0,"Hello"]]}, 1)
        _w_load_()(0)
        _w_load_()(1)
    `)
    t.assert.strictEqual(trimLines((await handler.transform(content, 'test.js', 1)).code), expected)
    // also on SSR
    t.assert.strictEqual(trimLines((await handler.transform(content, 'test.js', 1, true)).code), expected)
})

test('Compiled and manifest', async (t: TestContext) => {
    await handler.compile(1, true)
    const compiledPath = resolve(import.meta.dirname, defaultConfig.localesDir, generatedDir, 'test.0.en.compiled.js')
    const compiled = await inMemFS.read(compiledPath)
    t.assert.strictEqual(
        trimLines(compiled!),
        trimLines(`
            /** @type import('wuchale').CompiledElement[] */
            export let c = ["Hello","/foo/bar#445/34"]
            export let v = 1
        `),
    )
    const manifestPath = resolve(import.meta.dirname, defaultConfig.localesDir, generatedDir, 'test.0.manifest.js')
    const content = await inMemFS.read(manifestPath)
    t.assert.strictEqual(
        trimLines(content!),
        trimLines(`
            /** @type {(string | string[] | {text: string | string[], context?: string, isUrl?: boolean})[]} */
            export const keys = ["Hello",{"text":"/foo/bar#445/34","isUrl":true}]
        `),
    )
})

test('Handle texts', async (t: TestContext) => {
    const txts = [newText({ body: 'Hallo' })] // Hello not new after compile(1, true)
    const hmrKeys = await handler.handleTexts(txts, 'foo.ts', 1)
    t.assert.strictEqual(handler.storageUpdated, true)
    t.assert.deepStrictEqual(hmrKeys, ['Hallo'])
    const msgs1 = [newText({ body: 'Hallo', context: undefined })]
    await handler.handleTexts(msgs1, 'foo.ts', 1)
    t.assert.strictEqual(handler.storageUpdated, false)
    await handler.handleTexts(txts, 'bar.ts', 1)
    t.assert.strictEqual(handler.storageUpdated, true)
})

test('Handler compiles only when necessary', async (t: TestContext) => {
    const handler = await makeHandler()
    const txts = [newText({ body: 'Hello' })]
    let saveCalls = 0
    let compileCalls = 0
    const handlerSaveStorage = handler.saveStorage.bind(handler)
    const handlerCompile = handler.compile.bind(handler)
    handler.saveStorage = async () => {
        saveCalls++
        await handlerSaveStorage()
    }
    handler.compile = async (...args) => {
        compileCalls++
        return handlerCompile(...args)
    }
    await handler.handleTexts(txts, 'foo.ts', 0)
    t.assert.strictEqual(handler.storageUpdated, true)
    t.assert.strictEqual(saveCalls, 1)
    t.assert.strictEqual(compileCalls, 1)
    await handler.handleTexts(txts, 'bar.ts', 0)
    t.assert.strictEqual(handler.storageUpdated, true)
    t.assert.strictEqual(saveCalls, 2)
    t.assert.strictEqual(compileCalls, 1)
})

test('Fallback chains', (t: TestContext) => {
    const chains = getFallbackChains(
        {
            'fr-ch': 'de-en',
            de: 'fr',
        },
        ['fr-ch', 'de-en', 'de', 'fr', 'en'],
        'en',
    )
    t.assert.deepStrictEqual(
        chains,
        new Map([
            ['en', ['en']],
            ['fr-ch', ['fr-ch', 'de-en', 'de', 'fr', 'en']],
            ['de-en', ['de-en', 'de', 'fr', 'en']],
            ['de', ['de', 'fr', 'en']],
            ['fr', ['fr', 'en']],
        ]),
    )
})

test('Placeholders preserve non-breaking spaces when normalizing ASCII whitespace', async (t: TestContext) => {
    const handler = await makeHandler()
    const txts = [
        newText({
            body: 'Certified to ISO\u00a0{0}',
            placeholders: [['0', "  fn('ISO\u00a027001') \t\n  ?  a\u00a0:\u00a0b  "]],
            path: [{ type: 'element', name: 'p' }],
        }),
    ]
    await handler.handleTexts(txts, 'nbsp.svelte', 0)
    const item = handler.sharedState.catalog.get('Certified to ISO\u00a0{0}')
    t.assert.ok(item)
    t.assert.deepStrictEqual(item.references[0]?.refs[0]?.placeholders, [
        ['0', "fn('ISO\u00a027001') ? a\u00a0:\u00a0b"],
    ])
})
