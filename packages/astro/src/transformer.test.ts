// $ node --import ../../wuchale/testing/resolve.ts %f

import { test } from 'node:test'
import { IndexTracker, URLHandler } from 'wuchale'
// @ts-expect-error
import { ts as astro, transformTest } from '../../wuchale/testing/utils.ts'
import { defaultArgs, defaultRuntime } from './index.js'
import { AstroTransformer } from './transformer.js'

const urlHandler = new URLHandler([], 'en')
const catalogExpr = { plain: '_w_load_()', reactive: '_w_load_rx_()' }

const getOutput = (content: string, filename = 'test.astro') =>
    new AstroTransformer(
        {
            content,
            filename,
            index: new IndexTracker(true),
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

test('Expression with elements preserves sibling text without unbound _w_ctx_', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <div>
                <p>Some intro copy here</p>
                {cond ? (<p>Empty note here</p>) : null}
            </div>
        `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <div>
            <p>{_w_runtime_(1)}</p>
            {cond ? (<p>{_w_runtime_(0)}</p>) : null}
        </div>
    `,
        ['Empty note here', 'Some intro copy here'],
    )
})

test('Element-only conditional expression does not lose sibling text', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <div>
                {a ? <div><hr /></div> : null}
                <p>Hello world, this text is lost.</p>
            </div>
        `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <div>
            {a ? <div><hr /></div> : null}
            <p>{_w_runtime_(0)}</p>
        </div>
    `,
        ['Hello world, this text is lost.'],
    )
})

test('Expression containing element as inline placeholder extracts both messages', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <div>Intro text {cond && <b>Bold text</b>} trailing</div>
        `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <div>{_w_Tx_({
            x: _w_runtime_.c(1),
            a: [cond && <b>{_w_runtime_(0)}</b>]
        })}</div>
    `,
        ['Bold text', { body: 'Intro text {0} trailing', placeholders: [['0', 'cond && <b>Bold text</b>']] }],
    )
})

test('Nested markup inside conditional expression remains translatable', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <div>
                <p>Intro</p>
                {cond ? <p>Hello <b>friend</b>!</p> : <p>Waiting</p>}
            </div>
        `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <div>
            <p>{_w_runtime_(3)}</p>
            {cond ? <p>{_w_Tx_({
                x: _w_runtime_.c(0),
                t: [_w_ctx_ => <b>{_w_runtime_.x(_w_ctx_)}</b>]
            })}</p> : <p>{_w_runtime_(2)}</p>}
        </div>
    `,
        ['Hello <0>friend</0>!', 'Waiting', 'Intro'],
    )
})

test('Fragment inside conditional expression preserves sibling text', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <div>
                <p>Intro</p>
                {cond ? <><p>Empty note here</p></> : null}
            </div>
        `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <div>
            <p>{_w_runtime_(1)}</p>
            {cond ? <><p>{_w_runtime_(0)}</p></> : null}
        </div>
    `,
        ['Empty note here', 'Intro'],
    )
})

test('Nested conditional expressions with markup isolate each level', async t => {
    transformTest(
        t,
        await getOutput(astro`
            <p>Intro</p>
            <div>{a ? <span>Hello {b ? <b>Bold</b> : null}</span> : null}</div>
        `),
        astro`
        ---
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        import _w_Tx_ from "@wuchale/astro/runtime.js"
        const _w_runtime_ = _w_load_();
        ---
        <p>{_w_runtime_(2)}</p>
        <div>{a ? <span>{_w_Tx_({
            x: _w_runtime_.c(1),
            a: [b ? <b>{_w_runtime_(0)}</b> : null]
        })}</span> : null}</div>
    `,
        ['Bold', { body: 'Hello {0}', placeholders: [['0', 'b ? <b>Bold</b> : null']] }, 'Intro'],
    )
})
