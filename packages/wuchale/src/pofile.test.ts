// $ node --import ../testing/resolve.ts %f

import { resolve } from 'node:path'
import { type TestContext, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import PO from 'pofile'
// @ts-expect-error
import { inMemFS } from '../testing/utils.ts'
import { POFile, pofile } from './pofile.js'
import { type CatalogStorage, type Item, newItem } from './storage.js'

const root = '/projects'

const itemFull = newItem(
    {
        translations: new Map([
            ['en', 'Hello'],
            ['es', 'Hola'],
        ]),
        references: [
            {
                file: 'src/file1.ts',
                refs: [null],
            },
            {
                file: 'src/file2.ts',
                refs: [{ placeholders: [['0', 'foo: bar;']] }, null],
            },
        ],
        attribs: { ai: true },
    },
    ['en', 'es'],
)

const itemMin: Item = { ...itemFull, references: itemFull.references.map(r => ({ ...r, refs: [null] })) }

export function testStorage(storage: CatalogStorage, name: string, minimal = false) {
    const item = minimal ? itemMin : itemFull

    test(`${name} round-trips metadata`, async (t: TestContext) => {
        await storage.save([item])
        const items = await storage.load()
        t.assert.deepStrictEqual(items[0]!.references, item.references)
        t.assert.partialDeepStrictEqual(items[0]!.attribs, item.attribs)
    })

    test(`${name} loads items without the source locale file`, async (t: TestContext) => {
        await storage.save([item])
        await inMemFS.unlink(resolve(root, 'src/locales/en.po'))
        const items = await storage.load()
        t.assert.deepStrictEqual(items[0]!.translations.get('en'), 'Hello')
        t.assert.deepStrictEqual(items[0]!.translations.get('es'), 'Hola')
    })

    test(`${name} removes stale catalogs`, async (t: TestContext) => {
        await storage.save([])
        const catPath = resolve(root, 'src/locales/en.po')
        t.assert.strictEqual(await inMemFS.exists(catPath), false)
    })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const pofileOpts = {
        location: 'src/locales/{locale}.po',
        separateUrls: true,
        locales: ['en', 'es'],
        root,
        haveUrl: true,
        localesDir: 'src/locales',
        sourceLocale: 'en',
        fs: inMemFS,
    }
    const po = new POFile(pofileOpts)

    testStorage(po, 'POFile')

    test('POFile parses large catalog entries without calling PO.parse on them', async (t: TestContext) => {
        const entries = Array.from(
            { length: 5000 },
            (_, i) => `#: src/file-${i}.svelte\n#: src/other-${i}.svelte\nmsgid "Message ${i}"\nmsgstr "Mensaje ${i}"`,
        )
        const content = `msgid ""\nmsgstr ""\n\n${entries.join('\n\n')}\n`
        await inMemFS.write(po.filesByLoc.get('es')!, content)
        const parse = t.mock.method(PO, 'parse')
        const catalog = await po.loadRaw('es')
        parse.mock.restore()
        t.assert.strictEqual(
            parse.mock.calls.some(call => call.arguments[0].includes('Message ')),
            false,
        )
        t.assert.strictEqual(catalog?.items.length, entries.length)
        t.assert.deepStrictEqual(catalog?.items.at(-1)?.references, ['src/file-4999.svelte', 'src/other-4999.svelte'])
        t.assert.deepStrictEqual(catalog?.items.at(-1)?.msgstr, ['Mensaje 4999'])
    })

    test('POFile preserves PO syntax and metadata', async (t: TestContext) => {
        const header = '# Catalog\n\n#. Notes\n\nmsgid ""\nmsgstr ""\n"Plural-Forms: "\n"nplurals=3;\\n"\n\n'
        const entries = String.raw`# Translator
#. 0: count
#: src/file.ts
#, fuzzy,ai
#| msgid "previous"
msgctxt "menu"
" label"
msgid "one"
" item"
msgid_plural "many"
" items"
msgstr[0] "uno"
msgstr[1] "dos"
"\n\"\\\x41\101"
msgstr[2] ""

#~ msgid "old"
#~ msgstr "viejo"

#~ msgid "mixed"
msgstr "mixto"`
        for (const content of [
            '',
            ' \n',
            '"Language: es"\n\nmsgid "hello"\nmsgstr "hola"',
            entries,
            (header + entries).replaceAll('\n', '\r\n'),
            `msgid ""\nmsgstr ""\n${entries}`,
        ]) {
            await inMemFS.write(po.filesByLoc.get('es')!, content)
            t.assert.deepStrictEqual(await po.loadRaw('es'), PO.parse(content))
        }
    })

    test('POFile skips unlinking non existent catalogs', async (t: TestContext) => {
        let unlinkCalls = 0
        const fs = {
            ...inMemFS,
            unlink(file: string) {
                unlinkCalls++
                return inMemFS.unlink(file)
            },
        }
        const po = new POFile({ ...pofileOpts, fs })
        await po.save([itemFull])
        const reloaded = new POFile({ ...pofileOpts, fs })
        await reloaded.load()
        unlinkCalls = 0
        await reloaded.save([itemFull])
        t.assert.strictEqual(unlinkCalls, 0)
    })

    test('pofile defaults dir to localesDir', async (t: TestContext) => {
        const storage = await pofile()({
            locales: ['en'],
            root,
            localesDir: 'custom/locales',
            sourceLocale: 'en',
            fs: inMemFS,
        })
        t.assert.strictEqual(storage.key, resolve(root, 'custom/locales/{locale}.po'))
        t.assert.deepStrictEqual(storage.files, [resolve(root, 'custom/locales/en.po')])
    })
}
