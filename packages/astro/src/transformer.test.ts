// $ node --import ../../wuchale/testing/resolve.ts %f

import { test } from 'node:test'
import { IndexTracker, URLHandler } from 'wuchale'
// @ts-expect-error
import { ts as astro, transformTest } from '../../wuchale/testing/utils.ts'
import { defaultArgs, defaultRuntime } from './index.js'
import { AstroTransformer } from './transformer.js'

const urlHandler = new URLHandler([], 'en')
const catalogExpr = { plain: '_w_load_()', reactive: '_w_load_rx_()' }

const getOutput = (content: string, filename = 'test.astro', index = new IndexTracker(true)) =>
    new AstroTransformer(
        {
            content,
            filename,
            index,
            expr: catalogExpr,
            matchUrl: urlHandler.match,
        },
        defaultArgs.heuristic,
        defaultArgs.patterns,
        defaultRuntime,
    ).transformAs('@wuchale/astro/runtime.js')

test('Basic markup with unicode', async t => {
    transformTest(
        t,
        await getOutput(astro`
        <p>Hello 😋</p>
        <p data-novalue>Hello</p>
    `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <p>{_w_runtime_(0)}</p>
        <p data-novalue>{_w_runtime_(1)}</p>
    `,
        ['Hello 😋', 'Hello'],
    )
})

test('Comment before frontmatter', async t => {
    transformTest(
        t,
        await getOutput(astro`
        <!-- foo -->
        ---
        ---
        <p>Hello</p>
    `),
        astro`
        <!-- foo -->
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <p>{_w_runtime_(0)}</p>
    `,
        ['Hello'],
    )
})

test('Ignore and include', async t => {
    transformTest(
        t,
        await getOutput(astro`
        <div>
            <svg><path d="M100 200" /></svg>
            <p>{'hello there'}</p>
            <!-- @wc-ignore -->
            <span>Ignore this</span>
            <!-- @wc-include -->
            {'include this'}
        </div>
    `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <div>
            <svg><path d="M100 200" /></svg>
            <p>{'hello there'}</p>
            <!-- @wc-ignore -->
            <span>Ignore this</span>
            <!-- @wc-include -->
            {_w_runtime_(0)}
        </div>
    `,
        ['include this'],
    )
})

test('Object attributes', async t => {
    transformTest(
        t,
        await getOutput(astro`<Comp objProps={{foo: 'Hello', bar: 67}} {...foo['Hello']} />`),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <Comp objProps={{foo: _w_runtime_(0), bar: 67}} {...foo[_w_runtime_(0)]} />
    `,
        ['Hello', 'Hello'],
    )
})

test('Frontmatter block', async t => {
    transformTest(
        t,
        await getOutput(astro`
            ---
            export const foo = {
                bar: 'Not extracted',
                extract: () => 'Extracted',
            }
            if (hello == 'world') 'ignore'
            return Astro.rewrite("/404");
            ---
    `),
        astro`
            ---
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import _w_Tx_ from "@wuchale/astro/runtime.js"
            const _w_runtime_ = _w_load_();
            export const foo = {
                bar: 'Not extracted',
                extract: () => {
                    const _w_runtime_ = _w_load_();
                    return _w_runtime_(0)
                },
            }
            if (hello == 'world') 'ignore'
            return Astro.rewrite("/404");
            ---
    `,
        ['Extracted'],
    )
})

test('Ignore file', async t => {
    transformTest(
        t,
        await getOutput(astro`
        <!-- @wc-ignore-file -->
        <p>Ignored</p>
        <p>Ignored</p>
    `),
        undefined,
        [],
    )
})

test('Context', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <p>{/* @wc-context: music */ 'String'}</p>
            <p>{/* @wc-context: programming */ 'String'}</p>
            <!-- @wc-context: door -->
            <p>Close</p>
            <!-- @wc-context: distance -->
            <p>Close</p>
        `),
        astro`
            ---
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import _w_Tx_ from "@wuchale/astro/runtime.js"
            const _w_runtime_ = _w_load_();
            ---
            <p>{/* @wc-context: music */ _w_runtime_(0)}</p>
            <p>{/* @wc-context: programming */ _w_runtime_(1)}</p>
            <!-- @wc-context: door -->
            <p>{_w_runtime_(2)}</p>
            <!-- @wc-context: distance -->
            <p>{_w_runtime_(3)}</p>
            `,
        ['String', 'String', 'Close', 'Close'],
    )
})

test('Plural', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <p>{plural(items, ['One item', '# items'])}</p>
            `),
        astro`
            ---
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import _w_Tx_ from "@wuchale/astro/runtime.js"
            const _w_runtime_ = _w_load_();
            ---
            <p>{plural(items, _w_runtime_.p(0), _w_runtime_.l)}</p>
    `,
        [{ body: ['One item', '# items'] }],
    )
})

test('Nested and mixed', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <p>Hello and <b>welcome to <i>the app {appName}</i></b>!</p>
        `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <p>{_w_Tx_({
            x: _w_runtime_.c(0),
            t: [_w_ctx_ => <b>{_w_Tx_({
                x: _w_ctx_,
                n: true,
                t: [_w_ctx_ => <i>{_w_Tx_({
                    x: _w_ctx_,
                    n: true,
                    a: [appName]
            })}</i>]
            })}</b>]
        })}</p>
    `,
        ['Hello and <0>welcome to <0>the app {0}</0></0>!'],
    )
})

test('Conditional Astro markup keeps sibling and branch messages', async t => {
    for (const expression of ['done ? <p>Finished</p> : <p>Waiting</p>', 'done && <p>Finished</p>']) {
        const index = new IndexTracker(true)
        const out = await getOutput(
            `
            <div>
                <h2>Google Fit</h2>
                {${expression}}
            </div>
        `,
            'test.astro',
            index,
        )
        const messages = expression.includes('?') ? ['Google Fit', 'Finished', 'Waiting'] : ['Google Fit', 'Finished']
        t.assert.deepStrictEqual(out.txts.map(txt => txt.body).sort(), messages.sort())
        const code = out.output('import { _w_load_, _w_load_rx_ } from "./loader.js"').code
        for (const message of messages) {
            const tag = message === 'Google Fit' ? 'h2' : 'p'
            t.assert.ok(code.includes(`<${tag}>{_w_runtime_(${index.get(message)})}</${tag}>`))
        }
        t.assert.doesNotMatch(code, /_w_ctx_/)
    }
})

test('Astro expression markup remains a placeholder in surrounding text', async t => {
    const index = new IndexTracker(true)
    const out = await getOutput('<p>Welcome {<b>friend</b>}!</p>', 'test.astro', index)
    t.assert.deepStrictEqual(out.txts.map(txt => txt.body).sort(), ['Welcome {0}!', 'friend'].sort())
    t.assert.deepStrictEqual(out.txts.find(txt => txt.body === 'Welcome {0}!')?.placeholders, [['0', '<b>friend</b>']])
    const code = out.output('import { _w_load_, _w_load_rx_ } from "./loader.js"').code
    t.assert.ok(code.includes(`x: _w_runtime_.c(${index.get('Welcome {0}!')})`))
    t.assert.ok(code.includes(`a: [<b>{_w_runtime_(${index.get('friend')})}</b>]`))
    t.assert.doesNotMatch(code, /_w_ctx_/)
})

test('Nested markup inside an Astro conditional branch remains translatable', async t => {
    const index = new IndexTracker(true)
    const out = await getOutput(
        '<div><h2>Google Fit</h2>{done ? <p>Hello <b>friend</b>!</p> : <p>Waiting</p>}</div>',
        'test.astro',
        index,
    )
    t.assert.deepStrictEqual(
        out.txts.map(txt => txt.body).sort(),
        ['Google Fit', 'Hello <0>friend</0>!', 'Waiting'].sort(),
    )
    const code = out.output('import { _w_load_, _w_load_rx_ } from "./loader.js"').code
    t.assert.ok(code.includes(`<h2>{_w_runtime_(${index.get('Google Fit')})}</h2>`))
    t.assert.ok(code.includes(`x: _w_runtime_.c(${index.get('Hello <0>friend</0>!')})`))
    t.assert.match(code, /t: \[_w_ctx_ => <b>\{_w_runtime_\.x\(_w_ctx_\)\}<\/b>\]/)
    t.assert.ok(code.includes(`: <p>{_w_runtime_(${index.get('Waiting')})}</p>`))
})
