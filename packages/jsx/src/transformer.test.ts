// $ node --import ../../wuchale/testing/resolve.ts %f

import { type TestContext, test } from 'node:test'
import { IndexTracker, URLHandler } from 'wuchale'
// @ts-expect-error
import { transformTest, ts as tsx } from '../../wuchale/testing/utils.ts'
import { defaultArgs, defaultRuntimeSolid } from './index.js'
import { JSXTransformer } from './transformer.js'

const urlHandler = new URLHandler([], 'en')
const catalogExpr = { plain: '_w_load_()', reactive: '_w_load_rx_()' }

const getOutput = (content: string, variant = 'default' as 'default' | 'solidjs') =>
    new JSXTransformer(
        {
            content,
            filename: 'test.tsx',
            index: new IndexTracker(true),
            expr: catalogExpr,
            matchUrl: urlHandler.match,
        },
        defaultArgs.heuristic,
        defaultArgs.patterns,
        variant === 'default' ? defaultArgs.runtime : defaultRuntimeSolid,
    ).transformJx(`@wuchale/jsx/runtime${variant === 'solidjs' ? '.solid' : ''}.jsx`, variant)

test('React basic', async t => {
    transformTest(
        t,
        getOutput(tsx`
        'use server'
        function Foo() {
            'use client'
            return <p>Hello</p>
        }
        function m() {
            return <p data-novalue>Hello</p>
        }
    `),
        tsx`
        'use server'
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import W_tx_ from "@wuchale/jsx/runtime.jsx"

        function Foo() {
            'use client'
            const _w_runtime_ = _w_load_rx_();
            return <p>{_w_runtime_(0)}</p>
        }

        function m() {
            const _w_runtime_ = _w_load_();
            return <p data-novalue>{_w_runtime_(0)}</p>
        }
    `,
        ['Hello', 'Hello'],
    )
})

test('React arrow function component', async t => {
    transformTest(
        t,
        getOutput(tsx`
        const Foo = () => {
            return <p>Hello</p>
        }
        const m = () => {
            return <p data-novalue>Hello</p>
        }
    `),
        tsx`
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import W_tx_ from "@wuchale/jsx/runtime.jsx"

        const Foo = () => {
            const _w_runtime_ = _w_load_rx_();
            return <p>{_w_runtime_(0)}</p>
        }

        const m = () => {
            const _w_runtime_ = _w_load_();
            return <p data-novalue>{_w_runtime_(0)}</p>
        }
    `,
        ['Hello', 'Hello'],
    )
})

test('SolidJS basic', async t => {
    transformTest(
        t,
        getOutput(
            tsx`
        function Foo(): Component {
            return <p>Hello</p>
        }
    `,
            'solidjs' as const,
        ),
        tsx`
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import W_tx_ from "@wuchale/jsx/runtime.solid.jsx"

        const _w_runtime_ = () => _w_load_rx_();
        function Foo(): Component {
            return <p>{_w_runtime_()(0)}</p>
        }
    `,
        ['Hello'],
    )
})

test('Ignore and include', async t => {
    transformTest(
        t,
        getOutput(tsx`
        function foo() {
            return <div>
                <svg><path d="M100 200" /></svg>
                <p>{'hello there'}</p>
                {/* @wc-ignore */}
                <span>Ignore this</span>
                {/* @wc-include */}
                {'include this'}
            </div>
        }
    `),
        tsx`
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import W_tx_ from "@wuchale/jsx/runtime.jsx"

        function foo() {
            const _w_runtime_ = _w_load_();
            return <div>
                <svg><path d="M100 200" /></svg>
                <p>{'hello there'}</p>
                {/* @wc-ignore */}
                <span>Ignore this</span>
                {/* @wc-include */}
                {_w_runtime_(0)}
            </div>
        }
    `,
        ['include this'],
    )
})

test('Ignore file', async t => {
    transformTest(
        t,
        getOutput(tsx`
        // @wc-ignore-file
        function Foo() {
            return <p>Ignored</p>
        }
        function Bar() {
            return <p>Ignored</p>
        }
    `),
        undefined,
        [],
    )
})

test('Context', async t => {
    transformTest(
        t,
        getOutput(tsx`
        const m = () => {
            return <>
                <p>{/* @wc-context: music */ 'String'}</p>
                <p>{/* @wc-context: programming */ 'String'}</p>
                {/* @wc-context: door */}
                <p>Close</p>
                {/* @wc-context: distance */}
                <p>Close</p>
            </>
        }`),
        tsx`
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/jsx/runtime.jsx"

            const m = () => {
                const _w_runtime_ = _w_load_();
                return <>
                    <p>{/* @wc-context: music */ _w_runtime_(0)}</p>
                    <p>{/* @wc-context: programming */ _w_runtime_(1)}</p>
                    {/* @wc-context: door */}
                    <p>{_w_runtime_(2)}</p>
                    {/* @wc-context: distance */}
                    <p>{_w_runtime_(3)}</p>
                </>
            }`,
        ['String', 'String', 'Close', 'Close'],
    )
})

test('Plural', async t => {
    transformTest(
        t,
        getOutput(tsx`
            function m() {
                return <p>{plural(items, ['One item', '# items'])}</p>
            }`),
        tsx`
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/jsx/runtime.jsx"

            function m() {
                const _w_runtime_ = _w_load_();
                return <p>{plural(items, _w_runtime_.p(0), _w_runtime_.l)}</p>
            }
    `,
        [{ body: ['One item', '# items'] }],
    )
})

test('Nested and mixed', async (t: TestContext) => {
    const out = getOutput(tsx`
        function m() {
            return <>
                <p>Hello and <b>welcome to <i>the app {appName}</i></b>!</p>
            </>
        }
    `)
    t.assert.deepStrictEqual(out.txts[0]?.placeholders, [['0.0.0', 'appName']])
    transformTest(
        t,
        out,
        tsx`
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/jsx/runtime.jsx"
            function m() {
                const _w_runtime_ = _w_load_();
                return <>
                    <p><W_tx_ t={[_w_ctx_ => <b key="_0"><W_tx_ t={[_w_ctx_ => <i key="_1"><W_tx_ x={_w_ctx_} n a={[appName]} /></i>]} x={_w_ctx_} n /></b>]} x={_w_runtime_.c(0)} /></p>
                </>
            }
    `,
        ['Hello and <0>welcome to <0>the app {0}</0></0>!'],
    )
})

test('Conditional JSX branches do not consume a sibling heading', t => {
    for (const expression of [
        'done ? <p>Finished</p> : <p>Waiting</p>',
        'done && <p>Finished</p>',
    ]) {
        const out = getOutput(`
            function Example({ done }) {
                return <div>
                    <h2>Google Fit</h2>
                    {${expression}}
                </div>
            }
        `)
        const messages = expression.includes('?') ? ['Google Fit', 'Finished', 'Waiting'] : ['Google Fit', 'Finished']
        t.assert.deepStrictEqual(
            out.txts.map(txt => txt.body).sort(),
            messages.sort(),
        )
        const code = out.output('import { _w_load_, _w_load_rx_ } from "./loader.js"').code
        for (const message of messages) {
            const tag = message === 'Google Fit' ? 'h2' : 'p'
            const index = out.txts.findIndex(txt => txt.body === message)
            t.assert.ok(code.includes(`<${tag}>{_w_runtime_(${index})}</${tag}>`))
        }
        t.assert.doesNotMatch(code, /_w_ctx_/)
    }
})

test('An element-only conditional does not lose a later sibling message', t => {
    const out = getOutput(tsx`
        export function Probe({ a }: { a: boolean }) {
            return (
                <div>
                    {a ? <div><hr /></div> : null}
                    <p>Hello world, this text is lost.</p>
                </div>
            )
        }
    `)
    t.assert.deepStrictEqual(
        out.txts.map(txt => txt.body),
        ['Hello world, this text is lost.'],
    )
    const code = out.output('import { _w_load_, _w_load_rx_ } from "./loader.js"').code
    t.assert.ok(code.includes('{a ? <div><hr /></div> : null}'))
    t.assert.ok(code.includes('<p>{_w_runtime_(0)}</p>'))
    t.assert.doesNotMatch(code, /_w_ctx_/)
})

test('JSX expression remains a placeholder in surrounding text', t => {
    const out = getOutput(tsx`
        function Example() {
            return <p>Welcome {<b>friend</b>}!</p>
        }
    `)
    t.assert.deepStrictEqual(
        out.txts.map(txt => txt.body).sort(),
        ['Welcome {0}!', 'friend'].sort(),
    )
    t.assert.deepStrictEqual(
        out.txts.find(txt => txt.body === 'Welcome {0}!')?.placeholders,
        [['0', '<b>friend</b>']],
    )
    const code = out.output('import { _w_load_, _w_load_rx_ } from "./loader.js"').code
    const parentIndex = out.txts.findIndex(txt => txt.body === 'Welcome {0}!')
    const childIndex = out.txts.findIndex(txt => txt.body === 'friend')
    t.assert.ok(code.includes(`x={_w_runtime_.c(${parentIndex})}`))
    t.assert.ok(code.includes(`a={[<b>{_w_runtime_(${childIndex})}</b>]}`))
    t.assert.doesNotMatch(code, /_w_ctx_/)
})
