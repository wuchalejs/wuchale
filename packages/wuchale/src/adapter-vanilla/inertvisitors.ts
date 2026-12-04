import type * as Estree from 'acorn'
import type { Text } from '../text.js'

export default class {
    visitEmptyStatement(): Text[] {
        return []
    }
    visitArrayPattern(): Text[] {
        return []
    }
    visitBreakStatement(): Text[] {
        return []
    }
    visitCatchClause(): Text[] {
        return []
    }
    visitClassBody(): Text[] {
        return []
    }
    visitClassExpression(_node: Estree.ClassExpression): Text[] {
        return []
    }
    visitContinueStatement(): Text[] {
        return []
    }
    visitDebuggerStatement(): Text[] {
        return []
    }
    visitExportAllDeclaration(): Text[] {
        return []
    }
    visitExportSpecifier(): Text[] {
        return []
    }
    visitIdentifier(): Text[] {
        return []
    }
    visitImportAttribute(): Text[] {
        return []
    }
    visitImportDeclaration(): Text[] {
        return []
    }
    visitImportDefaultSpecifier(): Text[] {
        return []
    }
    visitImportExpression(): Text[] {
        return []
    }
    visitImportNamespaceSpecifier(): Text[] {
        return []
    }
    visitImportSpecifier(): Text[] {
        return []
    }
    visitMetaProperty(): Text[] {
        return []
    }
    visitMethodDefinition(): Text[] {
        return []
    } // handled inside visitClassDeclaration
    visitPrivateIdentifier(): Text[] {
        return []
    }
    visitPropertyDefinition(): Text[] {
        return []
    } // handled inside visitClassMembers
    visitStaticBlock(): Text[] {
        return []
    } // handled inside visitClassDeclaration
    visitSuper(): Text[] {
        return []
    }
    visitTemplateElement(): Text[] {
        return []
    }
    visitThisExpression(): Text[] {
        return []
    }
    visitThrowStatement(): Text[] {
        return []
    }
    visitUpdateExpression(): Text[] {
        return []
    }
    visitWithStatement(): Text[] {
        return []
    }
}
