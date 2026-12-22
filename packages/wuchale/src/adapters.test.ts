// $ node --import ../testing/resolve.ts %f

import { test } from 'node:test'
import { getKey } from './adapters.js'
import { createHeuristic, defaultHeuristicOpts, newText } from './text.js'

const heuristic = createHeuristic(defaultHeuristicOpts)

function markupTxt(body: string) {
    return newText({
        body: [body],
        path: [{ type: 'element', name: 'foo' }],
    })
}

function scriptTxt(body: string) {
    return newText({
        body,
        path: [{ type: 'function', name: 'myFn' }],
    })
}

const file = 'test.ts'

test('Default heuristic checks correct', t => {
    t.assert.equal(heuristic(markupTxt('Hello <0/>!'), file), 'message')
    t.assert.equal(heuristic(markupTxt('Hello <0>there</0>!'), file), 'message')
    t.assert.equal(heuristic(markupTxt('<0>Hello</0> there, <1>welcome</1>!'), file), 'message')
    t.assert.equal(heuristic(markupTxt('<0>Hello</0>, <1>and welcome</1>!'), file), false)
    t.assert.equal(heuristic(scriptTxt('{0} was successfully deleted!'), file), 'message')
    t.assert.equal(heuristic(scriptTxt("{0}'s role was updated to administrator."), file), 'message')
    t.assert.equal(heuristic(scriptTxt('{0}/api/users'), file), false)
    t.assert.equal(heuristic(scriptTxt('{0}'), file), false)
    t.assert.equal(heuristic(scriptTxt('Hello world'), file), 'message')
    t.assert.equal(heuristic(scriptTxt('someVariable'), file), false)
})

test('HTML ASCII whitespace collapsing preserves non-breaking spaces and scopes', t => {
    const elPath = [{ type: 'element' as const, name: 'p' }]
    t.assert.equal(newText({ body: 'Certified to ISO\u00a027001', path: elPath }).body, 'Certified to ISO\u00a027001')
    t.assert.equal(newText({ body: '\u00a0Hello\u00a0', path: elPath }).body, '\u00a0Hello\u00a0')
    t.assert.equal(newText({ body: 'ISO\u00a0\u00a027001', path: elPath }).body, 'ISO\u00a0\u00a027001')
    t.assert.equal(
        newText({ body: ' \t\n\f\rISO  \t\n\f\r\u00a0\t\n\f\r  27001\r\f\n\t ', path: elPath }).body,
        'ISO \u00a0 27001',
    )
    t.assert.equal(newText({ body: ' \t\n\f\rISO \t\n\f\r27001\r\f\n\t ', path: elPath }).body, 'ISO 27001')

    t.assert.equal(
        newText({ body: '  ISO  \n  27001  ', path: [{ type: 'function', name: 'myFn' }] }).body,
        '  ISO  \n  27001  ',
    )
    t.assert.equal(
        newText({ body: '  ISO  \n  27001  ', path: [{ type: 'attribute', name: 'title' }] }).body,
        '  ISO  \n  27001  ',
    )

    t.assert.equal(getKey('\u00a0Hello\u00a0'), '\u00a0Hello\u00a0')
    t.assert.equal(getKey('Hello\u00a0'), 'Hello\u00a0')
    t.assert.equal(getKey('Hello'), 'Hello')
    t.assert.notEqual(getKey('\u00a0Hello\u00a0'), getKey('Hello\u00a0'))
    t.assert.notEqual(getKey('\u00a0Hello'), getKey('Hello'))
    t.assert.equal(getKey('  Hello  '), 'Hello')
    t.assert.equal(getKey('\u00a0Hello\u00a0', 'ctx'), '\u00a0Hello\u00a0\nctx')
})
