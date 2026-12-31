# Registro de incidentes

Erros reais de agentes neste repositório e a mudança no harness que impede cada um de se repetir. O hash é o do commit dessa mudança: não reescreva o histórico (squash ou rebase) depois de registrar.

## 1. Testes unitários que não iniciavam depois do `npm ci`

- **Agente:** Claude Code.
- **O que aconteceu:** o agente instalou a API com `npm ci`, sem nenhum erro, e o Vitest nem iniciou: `Cannot find package 'vite'`. O `~/.npmrc` da máquina tinha `legacy-peer-deps=true`, e com isso o npm pula o `vite`, embora ele esteja no lockfile.
- **Mudança no harness:** o script de subida, `scripts/ambiente/up.mjs`, instala com `npm ci --legacy-peer-deps=false`, e cada pacote ganhou um `.npmrc` com o mesmo valor, para quem roda o `npm ci` na mão. Os dois vencem o da máquina.
- **Commits:** `3394049` (script de subida) e `b0e492b` (`.npmrc`)

## 2. Duas subidas simultâneas disputando o `.git/config`

- **Agente:** Claude Code.
- **O que aconteceu:** o agente pôs a ativação do hook no `npm run up` sem considerar que as worktrees dividem o mesmo `.git/config`. Com duas subindo juntas, uma falhou com `could not lock config file` e ficou fora do ar.
- **Mudança no harness:** a subida só grava a configuração quando ela falta e espera a trava ser liberada.
- **Commit:** `23fe78e`

## 3. Regra nova com lacuna e gates verdes

- **Agente:** Claude Code.
- **O que aconteceu:** o agente escreveu a G13, que confere comandos e caminhos citados na documentação, e os gates passaram. A regra, porém, ignorava o que estava entre aspas: `bash kit-gates/verificar.sh . "npm run <script>"` passava mesmo com um script inexistente. Só apareceu porque ele testou variações num script descartável, fora do repositório, que a próxima mudança na regra não teria.
- **Mudança no harness:** as variações viraram `scripts/gates/documentacao.test.mjs`, que roda dentro do `npm run gates` e, portanto, em todo commit. O `docs/gates.md` passou a pedir testes versionados para regra escrita à mão.
- **Commit:** `ff3201b`
