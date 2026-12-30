# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API.

## Pré-requisitos

- Node.js 22 ou superior
- Docker com `docker compose`

## Como rodar

Na raiz do projeto, a partir de um clone limpo:

```bash
npm run up
```

O comando instala as dependências, sobe o Postgres, aplica as migrations e a seed e deixa API, worker e front rodando em segundo plano. No fim, informa os endereços do front e da API, o banco, a pasta de anexos e a pasta de logs. Pode rodar de novo a qualquer momento: a seed não duplica, e a API, o worker e o front reiniciam com o código atual.

```bash
npm run down
```

Derruba só o que a subida desta cópia iniciou e guarda o banco e os anexos para a próxima. Para apagar os dois, use `npm run down -- --apagar-dados`.

### Várias cópias ao mesmo tempo

Cada cópia do repositório (outro clone ou uma `git worktree`) tem as suas portas, o seu Postgres, os seus anexos e o seu worker, escolhidos na primeira subida. Basta rodar `npm run up` em cada uma. As portas se mantêm entre subidas, a não ser que outro programa tenha tomado alguma.

Antes de mover ou apagar a pasta de uma cópia, rode nela `npm run down -- --apagar-dados`: o container e o volume ficam no Docker, fora da pasta.

### Configuração

A subida gera `api/.env` e `web/.env.local`. Endereços, banco e anexos são reescritos a cada subida; `AI_MODE`, `OPENAI_API_KEY`, `JWT_SECRET` e `TRIAGE_INTERVAL_MS` do `api/.env` são seus e ficam como você deixar.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## IA

Por padrão a API usa o modo fake (`AI_MODE=fake`), que classifica os chamados por palavras-chave e não precisa de chave nenhuma. Para usar a OpenAI, coloque `AI_MODE=openai` e preencha `OPENAI_API_KEY` no `api/.env` e rode `npm run up` de novo.

## Testes

**Unitários**, dentro de `api/` (não precisam de banco):

```bash
npm test
```

**Integração**, dentro de `api/`, com o ambiente no ar. Eles usam um banco separado, `balcao_test`, no Postgres desta cópia; a migration o cria na primeira vez:

```bash
DATABASE_URL="$(node --env-file=.env -p process.env.DATABASE_URL_TEST)" npx prisma migrate deploy
npm run test:integration
```

**Caixa-preta**, dentro de `blackbox/`, com o ambiente no ar e o endereço da API informado pela subida:

```bash
npm ci
API_URL=http://localhost:<porta da API> npm test
```

## Problemas comuns

- **A subida falhou**: a mensagem traz o fim do log do passo que falhou. Os logs completos ficam em `.balcao/logs/`.
- **Não lembro os endereços desta cópia**: estão em `.balcao/estado.json`, ou rode `npm run up` de novo.
- **Chamado fica "Em triagem" para sempre**: veja `.balcao/logs/worker.log` e rode `npm run up`.
