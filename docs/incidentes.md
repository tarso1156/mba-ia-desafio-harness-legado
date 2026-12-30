# Registro de incidentes

Erros reais de agentes neste repositório e a mudança no harness que impede cada um de se repetir. O hash é o do commit dessa mudança: não reescreva o histórico (squash ou rebase) depois de registrar.

## 1. Testes unitários que não iniciavam depois do `npm ci`

- **Agente:** Claude Code.
- **O que aconteceu:** o agente instalou a API com `npm ci`, sem nenhum erro, e o Vitest nem iniciou: `Cannot find package 'vite'`. O `~/.npmrc` da máquina tinha `legacy-peer-deps=true`, e com isso o npm pula o `vite`, embora ele esteja no lockfile.
- **Mudança no harness:** cada pacote ganhou um `.npmrc` com `legacy-peer-deps=false`, que vence o da máquina.
- **Commit:** `b0e492b`

## 2. Duas subidas simultâneas disputando o `.git/config`

- **Agente:** Claude Code.
- **O que aconteceu:** o agente pôs a ativação do hook no `npm run up` sem considerar que as worktrees dividem o mesmo `.git/config`. Com duas subindo juntas, uma falhou com `could not lock config file` e ficou fora do ar.
- **Mudança no harness:** a subida só grava a configuração quando ela falta e espera a trava ser liberada.
- **Commit:** `23fe78e`
