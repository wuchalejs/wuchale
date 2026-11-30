import { parse } from '@astrojs/compiler'
import type {
    AttributeNode,
    CommentNode,
    ComponentNode,
    CustomElementNode,
    ElementNode,
    ExpressionNode,
    FragmentNode,
    FrontmatterNode,
    Node,
    RootNode,
    TextNode,
} from '@astrojs/compiler/types'
import { tsPlugin } from '@sveltejs/acorn-typescript'
import type * as Estree from 'acorn'
import { Parser } from 'acorn'
import type { CodePattern, HeuristicFunc, RuntimeConf, Text, TransformCtx, TransformOutput } from 'wuchale'
import { MixedVisitor } from 'wuchale/adapter-utils'
import { parseScript, scriptParseOptionsWithComments, Transformer } from 'wuchale/adapter-vanilla'

const ExprParser = Parser.extend(tsPlugin())

export function parseExpr(content: string): [Estree.Expression, Estree.Comment[][]] {
    const [opts, comments] = scriptParseOptionsWithComments()
    return [ExprParser.parseExpressionAt(content, 0, opts), comments]
}

const rtRenderFunc = '_w_Tx_'

const u8decoder = new TextDecoder()

type MixedVisitorAstro = MixedVisitor<Node, TextNode, CommentNode, ExpressionNode>

export class AstroTransformer extends Transformer {
    byteArray: Uint8Array
    frontMatterStart?: number

    mixedVisitor: MixedVisitorAstro

    // astro's compiler gives wrong offsets for expressions
    correctedExprRanges: WeakMap<Node | AttributeNode, { start: number; end: number }> = new WeakMap()

    constructor(ctx: TransformCtx, heuristic: HeuristicFunc, patterns: CodePattern[], rtConf: RuntimeConf) {
        // trim() is VERY important, without it offset positions become wrong due to astro's parser
        ctx.content = ctx.content.trim()
        super(ctx, heuristic, patterns, rtConf)
        this.byteArray = new Uint8Array(Buffer.from(this.content))
        this.mixedVisitor = this.initMixedVisitor()
    }

    _byteOffsetToIndex(offset?: number) {
        // this is necessary because offsets come from astro's go parser, which works with bytes
        // and that can cause misalignments when there are unicode characters
        if (offset === undefined) {
            return -1
        }
        return u8decoder.decode(this.byteArray.slice(0, offset)).length
    }

    _saveCorrectedRanges(nodes: Node[], containerEnd: number) {
        for (const [i, child] of nodes.entries()) {
            if (child.type !== 'expression') {
                continue
            }
            let start = this._byteOffsetToIndex(child.position?.start?.offset)
            start = this.content.indexOf('{', start)
            const nextChild = nodes[i + 1]
            let end: number = this._byteOffsetToIndex(child.position?.end?.offset)
            if (nextChild != null) {
                end = this._byteOffsetToIndex(nextChild.position?.start?.offset)
                if (nextChild.type === 'expression') {
                    end = this.content.indexOf('{', end)
                }
            } else {
                end = this.content.lastIndexOf('}', containerEnd) + 1
            }
            this.correctedExprRanges.set(child, { start, end })
        }
    }

    getRange(node: Node | AttributeNode) {
        const corrected = this.correctedExprRanges.get(node)
        if (corrected) {
            return corrected
        }
        const { start, end } = node.position ?? {}
        return {
            start: this._byteOffsetToIndex(start?.offset),
            end: this._byteOffsetToIndex(end?.offset),
        }
    }

    initMixedVisitor(): MixedVisitorAstro {
        return new MixedVisitor({
            mstr: this.mstr,
            index: this.index,
            content: this.content,
            scopePath: this.scopePath,
            vars: this.vars.bind(this),
            getRange: this.getRange.bind(this),
            isText: node => node.type === 'text',
            isComment: node => node.type === 'comment',
            leaveInPlace: () => false,
            isExpression: node => node.type === 'expression',
            getTextContent: node => node.value,
            getCommentData: node => node.value.trim(),
            visitFunc: this.visitAs.bind(this),
            checkHeuristic: this.getHeuristicMessageType.bind(this),
            wrapNested: (index, hasExprs, nestedRanges, lastChildEnd) => {
                const vars = this.vars()
                let begin = `{${rtRenderFunc}({\nx: `
                if (index === null) {
                    // nested
                    begin += `${vars.nestCtx},\nn: true`
                } else {
                    begin += `${vars.rtCtx}(${index})`
                }
                if (nestedRanges.length > 0) {
                    for (const [i, [childStart, _, haveCtx]] of nestedRanges.entries()) {
                        let toAppend: string
                        if (i === 0) {
                            toAppend = `${begin},\nt: [`
                        } else {
                            toAppend = ', '
                        }
                        this.mstr.appendRight(childStart, `${toAppend}${haveCtx ? vars.nestCtx : '()'} => `)
                    }
                    begin = `]`
                }
                let end = '\n})}'
                if (hasExprs) {
                    begin += ',\na: ['
                    end = `]${end}`
                }
                this.mstr.appendLeft(lastChildEnd, begin)
                this.mstr.appendRight(lastChildEnd, end)
            },
        })
    }

    _parseAndVisitExpr(expr: string, startOffset: number, asScript = false): Text[] {
        const [ast, comments] = (asScript ? parseScript : parseExpr)(expr)
        this.comments = comments
        this.mstr.offset = startOffset
        const prevInitRTLen = this.initRuntimeInfo.length
        const txts = this.visit(ast)
        this.mstr.offset = 0 // restore
        for (const init of this.initRuntimeInfo.slice(prevInitRTLen)) {
            init[1] += this.frontMatterStart ?? 0
            if (init[2] !== null) {
                init[2] += this.frontMatterStart ?? 0
            }
        }
        return txts
    }

    visitexpression(node: ExpressionNode): Text[] {
        if (!node.children?.length) {
            // can be undefined!
            return []
        }
        let expr = ''
        const txts: Text[] = []
        const { start, end } = this.getRange(node)
        this._saveCorrectedRanges(node.children, end)
        const hasMarkup = node.children.some(part => part.type !== 'text')
        const prevMixedVisitor = this.mixedVisitor
        if (hasMarkup) {
            // Expression markup is evaluated in its own branch and must not share state with the enclosing element.
            this.mixedVisitor = this.initMixedVisitor()
        }
        try {
            this.inScope({ type: 'expression' }, () => {
                for (const part of node.children) {
                    if (part.type === 'text') {
                        expr += part.value
                        continue
                    }
                    txts.push(...this.visitAs(part))
                    const { start, end } = this.getRange(part)
                    expr += `"${' '.repeat(end - start)}"`
                }
                txts.push(...this._parseAndVisitExpr(expr, start + 1))
            })
        } finally {
            this.mixedVisitor = prevMixedVisitor
        }
        return txts
    }

    _visitChildren = (nodes: Node[], nestable: boolean): Text[] => {
        const scope = this.scopePath.at(-1)!
        return this.mixedVisitor.visit({
            children: nodes,
            nestable,
            commentDirectives: this.commentDirectives,
            useComponent: scope.type !== 'element' || scope.name !== 'title',
        })
    }

    visitfragment(node: FragmentNode): Text[] {
        const nestable = this.scopePath.at(-1)?.type === 'element'
        return this.inScope({ type: 'element', name: '' }, () => {
            const { end } = this.getRange(node)
            this._saveCorrectedRanges(node.children, end)
            return this._visitChildren(node.children, nestable)
        })
    }

    visitelement(node: ElementNode): Text[] {
        // Markup directly inside an expression must finish its own message before returning from the isolated visitor.
        const nestable = this.scopePath.at(-1)?.type === 'element'
        return this.inScope({ type: 'element', name: node.name }, () => {
            const txts: Text[] = []
            for (const attrib of node.attributes) {
                txts.push(...this.visitAs(attrib))
            }
            const { end } = this.getRange(node)
            this._saveCorrectedRanges(node.children, end)
            txts.push(...this._visitChildren(node.children, nestable))
            return txts
        })
    }

    visitcomponent(node: ComponentNode): Text[] {
        return this.visitelement(node as unknown as ElementNode)
    }

    'visitcustom-element'(node: CustomElementNode): Text[] {
        return this.visitelement(node as unknown as ElementNode)
    }

    visitattribute(node: AttributeNode): Text[] {
        let { start } = this.getRange(node)
        if (node.kind === 'spread') {
            return this.inScope({ type: 'attribute', name: '...' }, () => this._parseAndVisitExpr(node.name, start))
        }
        return this.inScope({ type: 'attribute', name: node.name }, () => {
            if (node.kind !== 'empty') {
                start = this.content.indexOf('=', start) + 1
            }
            if (node.kind === 'quoted') {
                const [pass, msgInfo] = this.checkHeuristicAllowNew(node.value)
                if (!pass) {
                    return []
                }
                this.mstr.update(start, start + node.value.length + 2, `{${this.literalRepl(msgInfo)}}`)
                return [msgInfo]
            }
            if (node.kind === 'expression') {
                start = this.content.indexOf(node.value, start)
                let expr = node.value
                if (expr.startsWith('...')) {
                    start += 3
                    expr = expr.slice(3)
                }
                return this._parseAndVisitExpr(expr, start)
            }
            return []
        })
    }

    visitfrontmatter(node: FrontmatterNode): Text[] {
        const { start } = this.getRange(node)
        this.frontMatterStart = this.content.indexOf('---', start) + 3
        const prevPath = this.scopePath
        this.scopePath = []
        const txts = this._parseAndVisitExpr(node.value, this.frontMatterStart, true)
        this.scopePath = prevPath
        return txts
    }

    visitroot(node: RootNode): Text[] {
        // node.children can be undefined!
        const children = node.children ?? []
        this._saveCorrectedRanges(children, this.content.length)
        return this.inScope({ type: 'element', name: '' }, () => this._visitChildren(children, false))
    }

    visitAs(node: Node | AttributeNode | Estree.AnyNode): Text[] {
        return this.visit(node as Estree.AnyNode)
    }

    async transformAs(rtFuncFile: string): Promise<TransformOutput> {
        const { ast } = await parse(this.content)
        const txts = this.visitAs(ast)
        if (this.frontMatterStart == null) {
            this.mstr.appendLeft(0, '---\n')
            this.mstr.appendRight(0, '---\n')
        }
        const initRuntime = this.initRuntime()
        if (initRuntime) {
            this.initRuntimeInfo.push([initRuntime, this.frontMatterStart ?? 0, null])
        }
        return this.finalize(txts, this.frontMatterStart ?? 0, `import ${rtRenderFunc} from "${rtFuncFile}"`)
    }
}
