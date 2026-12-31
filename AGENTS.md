# Balcão: guia para agentes

Central de chamados: API (Express + Prisma + Postgres) e worker de triagem em `api/`, front (React + Vite) em `web/`. Este arquivo é um índice; o detalhe está nos documentos do fim. Responda em português.

## Comandos

Rode tudo a partir da raiz.

| Para | Comando |
|---|---|
| Subir banco, API, worker e front (instala, migra e semeia) | `npm run up` |
| Derrubar o que esta cópia subiu, sem apagar os dados | `npm run down` |
| Rodar todos os gates | `npm run gates` |
| Rodar só algumas regras | `npm run gates -- G1 G2` |
| Testes unitários da API, sem banco | `cd api && npm test` |
| Caixa-preta, com o ambiente no ar | `cd blackbox && npm ci && API_URL=<endereço da API> npm test` |

- O endereço da API é o que o `npm run up` informa; depois, está em `api/.env` (`PORT`).
- Cada worktree tem portas, banco, anexos e worker próprios. Não escolha porta, não edite endereço e não encerre processo na mão: suba de novo, que ele resolve.
- `npm run up` pode rodar quantas vezes for preciso. Rode depois de trocar de branch, mudar dependência ou mexer em `api/.env`.
- Algo não subiu? Leia `.balcao/logs/api.log`, `.balcao/logs/worker.log` ou `.balcao/logs/web.log`.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Regras de camada

- `api/src/http/` traduz HTTP: chama serviços, nunca `@prisma/client` nem `api/src/repositories/`.
- `api/src/services/` tem a regra de negócio: não conhece `express`, `multer` nem `api/src/http/`, nem só por tipo.
- `api/src/repositories/` é o único lugar com `@prisma/client`; `api/src/integrations/`, o único com `openai`.
- `api/src/config/` e `web/src/config/` são os únicos lugares que leem variável de ambiente.
- `web/` não importa nada de `api/`: fala com ela por HTTP.
- `api/src/main.ts` e `api/src/jobs/triage-worker.ts` montam as peças; o resto as recebe por parâmetro.

## Antes de terminar

1. `npm run gates` passa. O hook roda o mesmo em todo commit; não o pule.
2. Gate vermelho se resolve no código: comentário de supressão e arquivo excluído da verificação não valem.
3. Mexeu na API? Rode a caixa-preta: rotas, corpos, status e códigos de erro não mudam sem pedido explícito.
4. Errou de um jeito que o harness deixou passar? Mude o harness e registre em `docs/incidentes.md`.

## Onde está o detalhe

- `docs/arquitetura.md`: onde cada coisa mora, como criar rota, erro e migration, e como testar.
- `docs/gates.md`: o que fazer quando cada regra acusa e como mudar uma regra.
- `docs/incidentes.md`: erros já cometidos por agentes e o que impede cada um de se repetir.
- `README.md`: visão para pessoas, configuração, testes de integração e problemas comuns.
