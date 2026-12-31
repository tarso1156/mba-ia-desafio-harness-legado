// Regras do ESLint próprias do Balcão. O ID do gate de cada uma está em scripts/gates/index.mjs.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

const estatico = (no) => {
  if (no?.type === 'Literal') return String(no.value)
  if (no?.type === 'TemplateLiteral' && !no.expressions.length) return no.quasis[0].value.cooked
  return null
}
const propriedade = (membro) => (membro.computed ? estatico(membro.property) : membro.property.name)

function declaradoNoArquivo(contexto, no) {
  for (let escopo = contexto.sourceCode.getScope(no); escopo; escopo = escopo.upper) {
    const variavel = escopo.set.get(no.name)
    if (variavel) return variavel.defs.length > 0
  }
  return false
}

const embrulho = new Set(['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', 'ChainExpression'])

/**
 * Só aceita `objeto.algo`, com `algo` conhecido e diferente de `env`. O resto (desestruturar,
 * guardar em variável, passar adiante, índice calculado) daria acesso ao env sem o gate ver.
 */
function podeLerEnv(no) {
  let atual = no
  while (embrulho.has(atual.parent.type)) atual = atual.parent
  const pai = atual.parent
  if (pai.type === 'UnaryExpression' && pai.operator === 'typeof') return false
  if (pai.type !== 'MemberExpression' || pai.object !== atual) return true
  const nome = propriedade(pai)
  return nome === null || nome === 'env'
}

const envSoNaConfig = {
  meta: {
    type: 'problem',
    schema: [{ enum: ['process', 'import.meta'] }],
    messages: { env: '{{fonte}}.env só pode ser lido na pasta config/. Exporte o valor de lá ou receba por parâmetro.' },
  },
  create(contexto) {
    const fonte = contexto.options[0]
    const acusar = (no) => contexto.report({ node: no, messageId: 'env', data: { fonte } })
    if (fonte === 'import.meta') {
      return {
        MetaProperty(no) {
          if (no.meta.name === 'import' && podeLerEnv(no)) acusar(no)
        },
      }
    }
    const modulo = (no, origem) => {
      if (/^(node:)?process$/.test(estatico(origem) ?? '')) acusar(no)
    }
    return {
      Identifier(no) {
        const pai = no.parent
        if (no.name === 'process') {
          if (pai.type === 'TSQualifiedName') {
            if (pai.left === no && pai.right.name === 'env') acusar(no)
            return
          }
          const ehNome =
            (pai.type === 'MemberExpression' && pai.property === no && !pai.computed) ||
            (pai.type === 'Property' && pai.key === no && !pai.computed && !pai.shorthand) ||
            /^(PropertyDefinition|MethodDefinition|TSPropertySignature|TSMethodSignature|TSTypeQuery)$/.test(pai.type)
          if (!ehNome && !declaradoNoArquivo(contexto, no) && podeLerEnv(no)) acusar(no)
        } else if (no.name === 'globalThis' || no.name === 'global') {
          if (declaradoNoArquivo(contexto, no)) return
          let base = no
          while (embrulho.has(base.parent.type)) base = base.parent
          const acesso = base.parent
          if (acesso.type === 'MemberExpression' && acesso.object === base) {
            if (propriedade(acesso) === 'process' && podeLerEnv(acesso)) acusar(no)
          } else if (acesso.type === 'VariableDeclarator' && acesso.id.type === 'ObjectPattern') {
            if (acesso.id.properties.some((p) => p.type === 'Property' && p.key.name === 'process')) acusar(no)
          }
        }
      },
      ImportDeclaration: (no) => modulo(no, no.source),
      ExportNamedDeclaration: (no) => modulo(no, no.source),
      ExportAllDeclaration: (no) => modulo(no, no.source),
      ImportExpression: (no) => modulo(no, no.source),
      TSExternalModuleReference: (no) => modulo(no, no.expression),
      CallExpression(no) {
        if (no.callee.type === 'Identifier' && no.callee.name === 'require') modulo(no, no.arguments[0])
      },
    }
  },
}

/** Complementa o dependency-cruiser: import.meta.glob, new URL, reference path e outros caminhos em texto. */
const frontNaoLeApi = {
  meta: { type: 'problem', schema: [], messages: { api: 'web/ não usa arquivos de api/ (caminho {{caminho}}). Declare no front o que ele precisa.' } },
  create(contexto) {
    const pasta = path.dirname(contexto.filename)
    const api = path.join(RAIZ, 'api') + path.sep
    const conferir = (no, texto) => {
      if (/^!?\.\.?\//.test(texto) && (path.resolve(pasta, texto.replace(/^!/, '')) + path.sep).startsWith(api)) {
        contexto.report({ loc: no.loc, messageId: 'api', data: { caminho: texto } })
      }
    }
    return {
      Literal: (no) => typeof no.value === 'string' && conferir(no, no.value),
      TemplateLiteral: (no) => conferir(no, no.quasis[0].value.cooked ?? ''),
      Program() {
        for (const c of contexto.sourceCode.getAllComments()) {
          const m = c.value.match(/^\/\s*<reference\s+path=["']([^"']+)["']/)
          if (m) conferir(c, m[1].startsWith('.') ? m[1] : `./${m[1]}`)
        }
      },
    }
  },
}

const semEnderecoFixo = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      endereco: 'Endereço fixo ("{{valor}}") faz duas cópias do Balcão colidirem. O valor vem do ambiente, pela pasta config/.',
      porta: 'Porta fixa ({{valor}}) faz duas cópias do Balcão colidirem. O valor vem do ambiente, pela pasta config/.',
    },
  },
  create(contexto) {
    const conferir = (no, texto) => {
      const m = texto?.match(/\blocalhost\b|\b127(\.\d+){3}\b|\b0\.0\.0\.0\b|\[::1?\]|^(\/var)?\/tmp(\/.*)?$/i)
      if (m) contexto.report({ node: no, messageId: 'endereco', data: { valor: m[0] } })
    }
    const numero = (no) => no?.type === 'Literal' && /^\d+$/.test(String(no.value)) && Number(no.value) > 0
    const reserva = (no) => (no?.type === 'LogicalExpression' ? (numero(no.right) ? no.right : reserva(no.left)) : numero(no) ? no : null)
    const conferirPorta = (no) => {
      const fixa = reserva(no)
      if (fixa) contexto.report({ node: fixa, messageId: 'porta', data: { valor: String(fixa.value) } })
    }
    const ehPorta = (nome) => typeof nome === 'string' && /(^|_)porta?$|Porta?$/i.test(nome) && !/(import|export|support|report|transport|viewport)$/i.test(nome)
    return {
      Literal: (no) => typeof no.value === 'string' && conferir(no, no.value),
      TemplateElement: (no) => conferir(no, no.value.cooked),
      JSXText: (no) => conferir(no, no.value),
      CallExpression(no) {
        if (no.callee.type === 'MemberExpression' && propriedade(no.callee) === 'listen') conferirPorta(no.arguments[0])
      },
      VariableDeclarator: (no) => no.id.type === 'Identifier' && ehPorta(no.id.name) && conferirPorta(no.init),
      Property: (no) => ehPorta(no.key.name ?? no.key.value) && conferirPorta(no.value),
    }
  },
}

const semSupressao = {
  meta: { type: 'problem', schema: [], messages: { supressao: 'Comentário "{{marca}}" esconde violação dos gates. Corrija o código.' } },
  create(contexto) {
    return {
      Program() {
        for (const c of contexto.sourceCode.getAllComments()) {
          const m = c.value.match(/eslint-(disable|enable)[\w-]*|^\s*eslint\s+[\w@/-]+\s*:|@ts-(ignore|expect-error|nocheck)|@(public|beta|alias|internal|lintignore|knipignore)\b/)
          if (m) contexto.report({ loc: c.loc, messageId: 'supressao', data: { marca: m[0].trim() } })
        }
      },
    }
  },
}

export default {
  rules: {
    'env-so-na-config': envSoNaConfig,
    'front-nao-le-api': frontNaoLeApi,
    'sem-endereco-fixo': semEnderecoFixo,
    'sem-supressao': semSupressao,
  },
}
