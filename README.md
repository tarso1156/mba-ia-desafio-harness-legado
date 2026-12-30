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

## Gates

```bash
npm run gates
```

Roda todas as verificações, sem parar na primeira falha, e termina com uma linha por violação (`<regra> <arquivo> (<detalhe>)`). Para rodar só algumas: `npm run gates -- G1 G2`. O mesmo comando roda antes de cada commit, pelo hook em `.githooks/pre-commit`, que o `npm run up` ativa.

| Regra | O que exige | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc` |
| G2 | Lint sem erro nem warning, sem `any` explícito, sem nada sem uso e sem comentário de supressão | ESLint |
| G3 | Testes unitários da API passam, e nenhum é pulado | Vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem `repositories/` | dependency-cruiser |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint, regra própria |
| G6 | `api/src/services/` não importa `express`, `multer` nem `http/` | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa nada de `api/` | dependency-cruiser e ESLint |
| G9 | Nenhum import circular | dependency-cruiser |
| G10 | Nenhum arquivo, export ou dependência sem uso | Knip |
| G11 | `@prisma/client` só em `api/src/repositories/` | dependency-cruiser |
| G12 | Nenhum endereço, porta ou pasta temporária fixos em `api/src/` e `web/src/` | ESLint, regra própria |

Os imports só de tipo contam em todas as regras de import.

### Regras próprias

- **G11, o Prisma fica nos repositórios.** O worker abria a própria conexão e repetia consultas por fora dos repositórios, e a G4 não via, porque só olha `http/`. A G11 fecha o resto da API.
- **G12, nada de endereço fixo.** O CORS só aceitava `http://localhost:5173`, o front caía em `http://localhost:4000` e os anexos iam para `/tmp/balcao/uploads`. Cada um deles fazia duas cópias do projeto colidirem ou conversarem com a cópia errada, sem erro nenhum. A regra vale também dentro de `config/`: se o valor falta, a subida falha e diz qual é.

Cada uma tem um exemplo de violação em `kit-gates/violacoes/`, no formato do kit. Com o `git status` limpo, este comando planta o exemplo, roda os gates, confere a linha na lista e desfaz:

```bash
bash kit-gates/verificar.sh . "npm run gates" G11
bash kit-gates/verificar.sh . "npm run gates" G12
```

Depois de mexer na configuração de uma ferramenta, rode o kit inteiro, sem a regra no fim.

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
