/*! Adapted from pofile 1.1.4 (lib/po.js)
Copyright (C) 2013-2017 Ruben Vermeersch
Copyright (C) 2012 Michael Holly

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import PO from 'pofile'

const escapes: Record<string, string> = { a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r' }

function extract(line: string) {
    return line
        .replace(/^[^"]*"|"$/g, '')
        .replace(/\\([abtnvfr'"\\?]|([0-7]{3})|x([0-9a-fA-F]{2}))/g, (_, esc, oct, hex) => {
            if (oct || hex) {
                return String.fromCharCode(Number.parseInt(oct || hex, oct ? 8 : 16))
            }
            return escapes[esc] ?? esc
        })
}

export function parsePO(content: string) {
    const sections = content.replaceAll('\r\n', '\n').split('\n\n')
    const headers: string[] = []
    let first = 0
    for (const section of sections) {
        if (!section) {
            break
        }
        if (/msgid\s+"[^"]/.test(section)) {
            headers.push('msgid ""')
            break
        }
        headers.push(section)
        first++
        if (section.includes('msgid ""')) {
            break
        }
    }
    const po = PO.parse(headers.join('\n\n'))
    // @ts-expect-error pofile declares parsePluralForms as returning PO
    const { nplurals } = PO.parsePluralForms(po.headers['Plural-Forms'] ?? '')
    // @ts-expect-error pofile omits Item constructor options
    const newItem = () => new PO.Item({ nplurals })
    let item = newItem()
    let field: 'msgid' | 'msgid_plural' | 'msgctxt' | 'msgstr' | undefined
    let plural = 0
    let obsoleteLines = 0
    let messageLines = 0

    function finish() {
        if (item.msgid) {
            item.obsolete = obsoleteLines >= messageLines
            po.items.push(item)
            item = newItem()
            obsoleteLines = messageLines = 0
        }
    }

    for (const raw of sections.slice(first).join('\n').split('\n')) {
        let line = raw.trim()
        const obsolete = line.startsWith('#~')
        if (obsolete) {
            line = line.slice(2).trim()
        }
        if (line.startsWith('#:')) {
            finish()
            item.references.push(line.slice(2).trim())
        } else if (line.startsWith('#,')) {
            finish()
            for (const flag of line.slice(2).trim().split(',')) {
                item.flags[flag] = true
            }
        } else if (/^#($|\s)/.test(line)) {
            finish()
            item.comments.push(line.slice(1).trim())
        } else if (line.startsWith('#.')) {
            finish()
            item.extractedComments.push(line.slice(2).trim())
        } else if (line) {
            if (line.startsWith('msgid_plural')) {
                field = 'msgid_plural'
                item.msgid_plural = extract(line)
            } else if (line.startsWith('msgid') || line.startsWith('msgctxt')) {
                finish()
                field = line.startsWith('msgid') ? 'msgid' : 'msgctxt'
                item[field] = extract(line)
            } else if (line.startsWith('msgstr')) {
                field = 'msgstr'
                plural = Number(line.match(/^msgstr\[(\d+)\]/)?.[1] ?? 0)
                item.msgstr[plural] = extract(line)
            } else if (field === 'msgstr') {
                item.msgstr[plural] += extract(line)
            } else if (field) {
                item[field] += extract(line)
            }
            messageLines++
        }
        if (obsolete) {
            obsoleteLines++
        }
    }
    finish()
    return po
}
