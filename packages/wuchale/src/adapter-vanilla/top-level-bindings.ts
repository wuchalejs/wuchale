import type * as Estree from 'acorn'

function patternNames(node: Estree.Pattern | null | undefined, out: string[] = []): string[] {
    if (!node) {
        return out
    }
    switch (node.type) {
        case 'Identifier':
            out.push(node.name)
            break
        case 'ObjectPattern':
            for (const prop of node.properties) {
                patternNames(prop.type === 'RestElement' ? prop : prop.value, out)
            }
            break
        case 'ArrayPattern':
            for (const elm of node.elements) {
                patternNames(elm, out)
            }
            break
        case 'AssignmentPattern':
            patternNames(node.left, out)
            break
        case 'RestElement':
            patternNames(node.argument, out)
            break
    }
    return out
}

type Init = Estree.Expression | Estree.TSAsExpression | Estree.TSSatisfiesExpression | null | undefined

function isFunctionInit(init: Init) {
    // const plural = ((n, noun) => noun) as Fn
    while (init && (init.type === 'TSAsExpression' || init.type === 'TSSatisfiesExpression')) {
        init = init.expression as Init
    }
    return init?.type === 'FunctionExpression' || init?.type === 'ArrowFunctionExpression'
}

/**
 * The names a program binds at its top level, each with whether it is a function the program defines right there
 * (`function plural() {}`, `const plural = () => {}`) rather than an import or another value. A code pattern should
 * leave calls to such a function alone: a module's own `function plural(count, noun)` is not the plural helper the
 * pattern describes.
 */
export function topLevelBindings(program: Estree.Program): Map<string, boolean> {
    const bindings = new Map<string, boolean>()
    for (const node of program.body) {
        let stmt: Estree.AnyNode | null | undefined = node
        if (stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportDefaultDeclaration') {
            stmt = stmt.declaration
        }
        if (!stmt) {
            continue
        }
        if (stmt.type === 'ImportDeclaration') {
            for (const spec of stmt.specifiers) {
                bindings.set(spec.local.name, false)
            }
        } else if (stmt.type === 'FunctionDeclaration' && stmt.id) {
            // `declare function` is a TSDeclareFunction: it only describes something defined elsewhere
            bindings.set(stmt.id.name, true)
        } else if (stmt.type === 'ClassDeclaration' && stmt.id) {
            bindings.set(stmt.id.name, false)
        } else if (stmt.type === 'VariableDeclaration' && !(stmt as { declare?: boolean }).declare) {
            for (const decl of stmt.declarations) {
                const defined = decl.id.type === 'Identifier' && isFunctionInit(decl.init as Init)
                for (const name of patternNames(decl.id)) {
                    bindings.set(name, defined)
                }
            }
        }
    }
    return bindings
}
