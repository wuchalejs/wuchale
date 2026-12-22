// $ node --import ../../wuchale/testing/resolve.ts %f

import { test } from 'node:test'
import { IndexTracker, URLHandler } from 'wuchale'
// @ts-expect-error
import { ts as svelte, transformTest, ts } from '../../wuchale/testing/utils.ts'
import { defaultArgs, svelteKitDefaultHeuristic } from './index.js'
import { SvelteTransformer } from './transformer.js'

const urlHandler = new URLHandler(['en'], 'en', {
    patterns: ['/translated/**', '/'],
    localize: true,
})
await urlHandler.initPatterns('foo', new Map(), new Map())

const catalogExpr = { plain: '_w_load_()', reactive: '_w_load_rx_()' }

const getOutput = (content: string, filename = 'test.svelte') =>
    new SvelteTransformer(
        {
            content,
            filename,
            index: new IndexTracker(true),
            expr: catalogExpr,
            matchUrl: urlHandler.match,
        },
        svelteKitDefaultHeuristic,
        defaultArgs.patterns,
        defaultArgs.runtime,
    ).transformSv('@wuchale/svelte/runtime.svelte')

test('Simple text and props destruct', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <script>
            let { label = 'Hello' } = $props()
        </script>
        <div>
            Hello
        </div>
        `),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
            let { label = _w_runtime_(0) } = $props()
        </script>
        <div>
            {_w_runtime_(0)}
        </div>
    `,
        ['Hello', 'Hello'],
    )
})

test('Script block', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <script lang="ts">
            const store = setContext('my-key', {
                save: (value: string) => {
                    const foo = 'Hello'
                }
            })
            const msg = {body: 'Hello'}
            const foo = () => 'Hello'
            if (hello == 'world') 'ignore'
        </script>
        {foo()} {msg.body}
        `),
        svelte`
        <script lang="ts">
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
            const store = setContext('my-key', {
                save: (value: string) => {
                    const foo = _w_runtime_(0)
                }
            })
            const msg = $derived({body: _w_runtime_(0)})
            const foo = () => _w_runtime_(0)
            if (hello == 'world') 'ignore'
        </script>
        {foo()} {msg.body}
        `,
        ['Hello', 'Hello', 'Hello'],
    )
})

test('JS module files', async t => {
    transformTest(
        t,
        await getOutput(
            ts`
            const varName = 'Simple bare assign'
            'No translation!' // simple expression
            const alreadyDerived = $derived(call('Foo'))
            noExtract('Foo')
            const txt = $derived('Hello')

            function foo() {
                return 'Should extract'
            }
        `,
            'test.svelte.js',
        ),
        ts`
        import { _w_load_, _w_load_rx_ } from "./loader.js"
        const _w_runtime_ = $derived(_w_load_rx_());

        const varName = $derived(_w_runtime_(0))
        'No translation!' // simple expression
        const alreadyDerived = $derived(call(_w_runtime_(1)))
        noExtract('Foo')
        const txt = $derived(_w_runtime_(2))

        function foo() {
            const _w_runtime_ = _w_load_();
            return _w_runtime_(3)
        }
    `,
        ['Simple bare assign', 'Foo', 'Hello', 'Should extract'],
    )
})

test('Simple element with new lines', async t => {
    transformTest(
        t,
        await getOutput(svelte`
            <script>
                // Intentionally empty
            </script>
            <p title={loggedIn && 'Hello'}>
                Hello
                There
            </p>`),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
            // Intentionally empty
        </script>
        <p title={loggedIn && _w_runtime_(0)}>
            {_w_runtime_(1)}
        </p>
    `,
        ['Hello', 'Hello There'],
    )
})

test('Ignore and include', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <div>
            <svg><path d="M100 200" /></svg>
            <p>{'hello there'}</p>
            <!-- @wc-ignore -->
            <span>Ignore this</span>
            <!-- @wc-include -->
            {'include this'}
        </div>
    `),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
        </script>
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

test('Ignore file', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <!-- @wc-ignore-file -->
        <p>Ignored</p>
        <p>Ignored</p>
        <p>Ignored</p>
    `),
        undefined,
        [],
    )
})

test('Keep as single unit', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <!-- @wc-unit -->
        <div>
            <p>Parag 1</p>
            <p>Parag 2</p>
            <p>Parag 3</p>
        </div>
    `),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
        </script>
        <!-- @wc-unit -->
        <div>
            {#snippet _w_snippet_0(_w_ctx_)}
                <p>{_w_runtime_.x(_w_ctx_)}</p>
            {/snippet}
            {#snippet _w_snippet_1(_w_ctx_)}
                <p>{_w_runtime_.x(_w_ctx_)}</p>
            {/snippet}
            {#snippet _w_snippet_2(_w_ctx_)}
                <p>{_w_runtime_.x(_w_ctx_)}</p>
            {/snippet}
            <W_tx_ t={[_w_snippet_0, _w_snippet_1, _w_snippet_2]} x={_w_runtime_.c(0)} />
        </div>
    `,
        ['<0>Parag 1</0> <1>Parag 2</1> <2>Parag 3</2>'],
    )
})

test('URLs', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <script>
            goto(\`/translated/\${44}\`)
            const url = {
                // @wc-url
                something: [\`/translated/somewhere/\${45}\`],
                foo: {
                    href: \`/translated/propertyhref\`,
                }
            }
        </script>
        <a href="/translated/hello">Hello</a>
        <a href={'/translated/hello/there'}>Hello</a>
        <a href="/translated/very/deep/link/{44}">Hello</a>
        <a href={\`/translated/\${44}\`}>Hello</a>
        <a href="/notinpattern">Hello</a>
        <a href="/">Hello</a>
        <a href="/#foo/bar">Hello</a>
    `),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
            goto(_w_localize_(_w_runtime_(0, [44]), _w_runtime_.l))
            const url = $derived({
                // @wc-url
                something: [_w_localize_(_w_runtime_(1, [45]), _w_runtime_.l)],
                foo: {
                    href: _w_localize_(_w_runtime_(2), _w_runtime_.l),
                }
            })
        </script>
        <a href={_w_localize_(_w_runtime_(3), _w_runtime_.l)}>{_w_runtime_(8)}</a>
        <a href={_w_localize_(_w_runtime_(4), _w_runtime_.l)}>{_w_runtime_(8)}</a>
        <a href={_w_localize_(_w_runtime_(5, [44]), _w_runtime_.l)}>{_w_runtime_(8)}</a>
        <a href={_w_localize_(_w_runtime_(0, [44]), _w_runtime_.l)}>{_w_runtime_(8)}</a>
        <a href="/notinpattern">{_w_runtime_(8)}</a>
        <a href={_w_localize_(_w_runtime_(6), _w_runtime_.l)}>{_w_runtime_(8)}</a>
        <a href={_w_localize_(_w_runtime_(7), _w_runtime_.l)}>{_w_runtime_(8)}</a>
    `,
        [
            { body: '/translated/{0}', type: 'url' },
            { body: '/translated/somewhere/{0}', type: 'url' },
            { body: '/translated/propertyhref', type: 'url' },
            { body: '/translated/hello', type: 'url' },
            { body: '/translated/hello/there', type: 'url' },
            { body: '/translated/very/deep/link/{0}', type: 'url' },
            { body: '/translated/{0}', type: 'url' },
            { body: '/', type: 'url' },
            { body: '/#foo/bar', type: 'url' },
            'Hello',
            'Hello',
            'Hello',
            'Hello',
            'Hello',
            'Hello',
            'Hello',
        ],
    )
})

test('SCSS no problem', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <style lang="scss">
          $primary: #4caf50;

          button {
            color: $primary;
            font-weight: bold;
          }
        </style>
    `),
        undefined,
        [],
    )
})

test('Exported snippet', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <script module>
            const tlMsg = 'Hello'
            export const bar = {
                feel: () => {
					const txt = 'Hello'
                    return foo
                }
            }
        </script>

        {#snippet foo(bar = 'Hello')}
            <div>Hello {bar}</div>
        {/snippet}
    `),
        svelte`
        <script module>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_mod_ = $derived(_w_load_rx_());
            const tlMsg = $derived(_w_runtime_mod_(0))
            export const bar = {
                feel: () => {
					const _w_runtime_mod_ = _w_load_();
					const txt = _w_runtime_mod_(0)
                    return foo
                }
            }
        </script>

        <script>
            const _w_runtime_ = $derived(_w_load_rx_());
        </script>

        {#snippet foo(bar = _w_runtime_mod_(0))}
            <div>
                <W_tx_ x={_w_runtime_mod_.c(1)} a={[bar]} />
            </div>
        {/snippet}
    `,
        ['Hello', 'Hello', 'Hello', 'Hello {0}'],
    )
})

test('Context', async t => {
    transformTest(
        t,
        await getOutput(svelte`
            <p>{/* @wc-context: music */ 'String'}</p>
            <p>{/* @wc-context: programming */ 'String'}</p>
            <!-- @wc-context: distance -->
            <p>Close</p>
            <!-- @wc-context: door -->
            Close
        `),
        svelte`
            <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
                import W_tx_ from "@wuchale/svelte/runtime.svelte"
                const _w_runtime_ = $derived(_w_load_rx_());
            </script>
            <p>{/* @wc-context: music */ _w_runtime_(0)}</p>
            <p>{/* @wc-context: programming */ _w_runtime_(1)}</p>
            <!-- @wc-context: distance -->
            <p>{_w_runtime_(3)}</p>
            <!-- @wc-context: door -->
            {_w_runtime_(2)}
    `,
        [
            { body: 'String', context: 'music' },
            { body: 'String', context: 'programming' },
            { body: 'Close', context: 'door' },
            { body: 'Close', context: 'distance' },
        ],
    )
})

test('Tags and directives', async t => {
    transformTest(
        t,
        await getOutput(svelte`
            {@render foo('Hello')}
            {@html 'Hello'}
            {@const a = 'Hello'}
            {let x = 'Hello'}
            <form on:submit|preventDefault>
                {const y = $derived('Hello')}
                <button on:click={() => alert('Hello')}>42</button>
            </form>
        `),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
        </script>
            {@render foo(_w_runtime_(0))}
            {@html _w_runtime_(0)}
            {@const a = _w_runtime_(0)}
            {let x = $derived(_w_runtime_(0))}
            <form on:submit|preventDefault>
                {const y = $derived(_w_runtime_(0))}
                <button on:click={() => alert(_w_runtime_(0))}>42</button>
            </form>
    `,
        ['Hello', 'Hello', 'Hello', 'Hello', 'Hello', 'Hello'],
    )
})

test('Nested and mixed with svelte:element', async t => {
    transformTest(
        t,
        await getOutput(svelte`
            <p>Hello and <svelte:element this="b">welcome to <i>the app {appName}</i></svelte:element>!</p>
            {#if tag === 'foo'}
                <Icon /> Name
            {:else if number}
                <pre>Foo bar</pre> Code
            {:else}
                <a><Test>{@render snip()}</Test> More</a>
            {/if}
            {#snippet snip()}
                Hello
            {/snippet}
        `),
        svelte`
            <script>
                import { _w_load_, _w_load_rx_ } from "./loader.js"
                import W_tx_ from "@wuchale/svelte/runtime.svelte"
                const _w_runtime_ = $derived(_w_load_rx_());
            </script>
            <p>
                {#snippet _w_snippet_3(_w_ctx_)}
                    <svelte:element this="b">
                        {#snippet _w_snippet_4(_w_ctx_)}
                            <i>
                                <W_tx_ x={_w_ctx_} n a={[appName]} />
                            </i>
                        {/snippet}
                        <W_tx_ t={[_w_snippet_4]} x={_w_ctx_} n />
                    </svelte:element>
                {/snippet}
                <W_tx_ t={[_w_snippet_3]} x={_w_runtime_.c(4)} />
            </p>
            {#if tag === 'foo'}
                {#snippet _w_snippet_0()}
                    <Icon />
                {/snippet}
                <W_tx_ t={[_w_snippet_0]} x={_w_runtime_.c(0)} />
            {:else if number}
                {#snippet _w_snippet_1()}
                    <pre>Foo bar</pre>
                {/snippet}
                <W_tx_ t={[_w_snippet_1]} x={_w_runtime_.c(1)} />
            {:else}
                <a>
                    {#snippet _w_snippet_2()}
                        <Test>{@render snip()}</Test>
                    {/snippet}
                    <W_tx_ t={[_w_snippet_2]} x={_w_runtime_.c(2)} />
                </a>
            {/if}
            {#snippet snip()}
                {_w_runtime_(3)}
            {/snippet}
    `,
        ['<0/> Name', '<0/> Code', '<0/> More', 'Hello', 'Hello and <0>welcome to <0>the app {0}</0></0>!'],
    )
})

test('Collapsing deep nested messages with declaration tags', async t => {
    transformTest(
        t,
        await getOutput(svelte`
            <div>
                Hello
                <div>
                    {const foo = 'in place'}
                    there
                    <b><i><s>someone</s></i></b>
                    <Bar />
                    {varName}
                </div>
                and
                {#if foo}
                    <div>
                        <b><i>user {user}</i></b> {name}
                    </div>
                {/if}
                {#if info}
                    <div>info</div>
                {/if}
            </div>
        `),
        svelte`
            <script>
                import { _w_load_, _w_load_rx_ } from "./loader.js"
                import W_tx_ from "@wuchale/svelte/runtime.svelte"
                const _w_runtime_ = $derived(_w_load_rx_());
            </script>
            <div>
                {#snippet _w_snippet_0(_w_ctx_)}
                    <div>
                        {const foo = 'in place'}
                        {#snippet _w_snippet_3(_w_ctx_)}
                            <b><i><s>{_w_runtime_.x(_w_ctx_)}</s></i></b>
                        {/snippet}
                        {#snippet _w_snippet_4()}
                            <Bar />
                        {/snippet}
                        <W_tx_ t={[_w_snippet_3, _w_snippet_4]} x={_w_ctx_} n a={[varName]} />
                    </div>
                {/snippet}
                {#snippet _w_snippet_1()}
                    {#if foo}
                        <div>
                            <b><i>
                                <W_tx_ x={_w_runtime_.c(0)} a={[user]} />
                            </i></b> {name}
                        </div>
                    {/if}
                {/snippet}
                {#snippet _w_snippet_2()}
                    {#if info}
                        <div>{_w_runtime_(1)}</div>
                    {/if}
                {/snippet}
                <W_tx_ t={[_w_snippet_0, _w_snippet_1, _w_snippet_2]} x={_w_runtime_.c(2)} />
            </div>
        `,
        [
            {
                body: 'user {0}',
                placeholders: [['0', 'user']],
            },
            'info',
            {
                body: 'Hello <0>there <0>someone</0> <1/> {0}</0> and <1/> <2/>',
                placeholders: [['0.0', 'varName']],
            },
        ],
    )
})

test('svelte:element uses static tag context', async t => {
    transformTest(
        t,
        await getOutput(svelte`
        <svelte:element this="style">
            color red
        </svelte:element>
    `),
        undefined,
        [],
    )
})

test('Mixed attribute', async t => {
    transformTest(
        t,
        await getOutput(svelte`
            <img alt="{name} at {width} pixels" />
        `),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
        </script>
        <img alt={_w_runtime_(0, [name, width])} />
        `,
        ['{0} at {1} pixels'],
    )
})

test('Non-breaking spaces preserved in extraction', async t => {
    transformTest(
        t,
        await getOutput(
            `<p>Certified to ISO&nbsp;27001</p>
            <p>Certified to ISO\u00a027001</p>
            <p> \t&nbsp;Hello&nbsp;\t </p>
            <p>ISO&nbsp;&nbsp;27001</p>
            <p>ISO \u00a0 27001</p>
            <p>Hello&nbsp;<span>world</span></p>
            <p>Hello&nbsp;{name}</p>
            <p>&nbsp;Hello&nbsp;</p>
            <p>Hello&nbsp;</p>
            <p>Hello</p>
            <p>foo \t\n\f\r bar</p>`,
        ),
        svelte`
        <script>
            import { _w_load_, _w_load_rx_ } from "./loader.js"
            import W_tx_ from "@wuchale/svelte/runtime.svelte"
            const _w_runtime_ = $derived(_w_load_rx_());
        </script>
        <p>{_w_runtime_(0)}</p>
        <p>{_w_runtime_(0)}</p>
        <p> \t{_w_runtime_(1)}\t </p>
        <p>{_w_runtime_(2)}</p>
        <p>{_w_runtime_(3)}</p>
        <p>
            {#snippet _w_snippet_0(_w_ctx_)}
                <span>{_w_runtime_.x(_w_ctx_)}</span>
            {/snippet}
            <W_tx_ t={[_w_snippet_0]} x={_w_runtime_.c(4)} />
        </p>
        <p>
            <W_tx_ x={_w_runtime_.c(6)} a={[name]} />
        </p>
        <p>{_w_runtime_(1)}</p>
        <p>{_w_runtime_(7)}</p>
        <p>{_w_runtime_(8)}</p>
        <p>{_w_runtime_(9)}</p>
        `,
        [
            'Certified to ISO\u00a027001',
            'Certified to ISO\u00a027001',
            '\u00a0Hello\u00a0',
            'ISO\u00a0\u00a027001',
            'ISO \u00a0 27001',
            'Hello\u00a0<0>world</0>',
            { body: 'Hello\u00a0{0}', placeholders: [['0', 'name']] },
            '\u00a0Hello\u00a0',
            'Hello\u00a0',
            'Hello',
            'foo bar',
        ],
    )
})
