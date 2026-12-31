# Arquitetura

## O caminho de um pedido

```
api/src/main.ts  monta repositórios, serviços e app
  http/routes/       lê a requisição, chama um serviço, escreve a resposta
  services/          valida, aplica a regra, lança DomainError
  repositories/      fala com o Postgres e devolve tipos de domain/
```

- **Rotas** são fábricas que recebem os serviços já prontos (veja `api/src/http/routes/stats.ts`). O usuário autenticado vem de `currentUser(res)`, em `api/src/http/middlewares/auth.ts`.
- **Serviços** são classes que recebem as dependências no construtor. Os tipos que cruzam camadas ficam em `api/src/domain/`.
- **Repositórios** exportam uma interface e a implementação com Prisma. O serviço depende da interface, e é isso que permite testá-lo sem banco.
- **O worker** (`api/src/jobs/triage-worker.ts`) é um processo separado, que classifica os chamados pendentes por `api/src/services/triage-service.ts`. No modo fake, `[falha-ia]` no título do chamado provoca uma falha de triagem.
- **O front** chama a API só por `web/src/api/client.ts`, que põe o token e trata os erros. Os tipos das respostas são do próprio front, em `web/src/api/`. Não há biblioteca de componentes: o CSS está em `web/src/styles.css`.

## Erros

Toda resposta de erro tem a forma `{ "error": "<código>", "message": "<texto>" }`. O serviço lança `DomainError` com um código de `api/src/domain/errors.ts`, e `api/src/http/errors.ts` o traduz para o status. Código novo entra nos dois arquivos; se faltar no segundo, a G1 acusa.

## Criar uma rota

1. Consulta nova: método na interface e na implementação, em `api/src/repositories/`.
2. Regra: serviço em `api/src/services/`, com o teste ao lado (`api/src/services/<nome>.test.ts`) e um repositório falso.
3. HTTP: fábrica em `api/src/http/routes/`, registrada em `api/src/http/app.ts`.
4. Montagem: instancie o serviço em `api/src/main.ts`.

## Mudar o banco

Com o ambiente no ar, altere `api/prisma/schema.prisma` e crie a migration:

```bash
cd api && npx prisma migrate dev --name <nome>
```

Depois rode `npm run up`, para a API e o worker pegarem o cliente novo. Migration já commitada não se edita: crie outra. A seed (`api/prisma/seed.ts`) roda em toda subida, então precisa poder repetir sem duplicar nada.

## Variáveis de ambiente

Variável nova entra no esquema de `api/src/config/env.ts` e, com um valor padrão, em `api/.env.example`. As que mudam de uma cópia para outra são geradas por `scripts/ambiente/env.mjs`. O front só recebe as que começam com `VITE_`, lidas em `web/src/config/env.ts`.

## Testes

| Suíte | Onde fica | Precisa de |
|---|---|---|
| Unitários | `api/src/**/*.test.ts`, ao lado do código | nada |
| Integração | `api/test/integration/` | banco no ar (comandos no `README.md`) |
| Caixa-preta | `blackbox/tests/` | API e worker no ar |

A caixa-preta é o contrato da API: se ela falhar, o errado é o código, não o teste.
