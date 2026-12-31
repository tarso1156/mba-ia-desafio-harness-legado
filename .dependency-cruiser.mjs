// O nome de cada regra é o ID do gate. Os tipos contam: ver tsPreCompilationDeps.
const pacote = (...nomes) => nomes.map((n) => `(^|node_modules/)${n}(/|$)`)
const PRISMA = pacote('@prisma/client', '\\.prisma/client')

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'G4',
      comment: 'http/ fala com services/, nunca com o banco.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: [...PRISMA, '^api/src/repositories(/|$)'] },
    },
    {
      name: 'G6',
      comment: 'services/ não conhece HTTP.',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: [...pacote('express', 'multer', '@types/express', '@types/multer', 'express-serve-static-core', '@types/express-serve-static-core'), '^api/src/http(/|$)'] },
    },
    {
      name: 'G7',
      comment: 'O pacote openai fica atrás de integrations/.',
      severity: 'error',
      from: { path: '^(api|web)/', pathNot: '^api/src/integrations/' },
      to: { path: pacote('openai') },
    },
    {
      name: 'G8',
      comment: 'O front só conhece a API por HTTP.',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '^(\\.\\./)*api/' },
    },
    {
      name: 'G9',
      comment: 'Nenhum ciclo, nem só de tipos.',
      severity: 'error',
      from: { path: '^(api|web)/src/' },
      to: { circular: true },
    },
    {
      name: 'G11',
      comment: 'Só repositories/ conhece o Prisma (http/ já é coberto pela G4).',
      severity: 'error',
      from: { path: '^api/src/', pathNot: '^api/src/(repositories|http)/' },
      to: { path: PRISMA },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Sem isto, import só de tipo é invisível e as regras passam caladas.
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { extensions: ['.ts', '.tsx', '.mts', '.cts', '.d.ts', '.js', '.jsx', '.mjs', '.cjs', '.json'] },
  },
}
