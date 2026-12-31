# Gates: o que fazer quando uma regra acusa

`npm run gates` roda tudo, sem parar na primeira falha, e termina com uma linha por violação: `<regra> <arquivo> (<detalhe>)`. Comece por G1 e G9: elas costumam explicar as outras. Um arquivo novo que ninguém usa ainda aparece também na G10; isso some quando você o liga ao resto.

| Regra | Como resolver |
|---|---|
| G1 | Corrija o tipo. Não use `as` para calar o erro. |
| G2 | Remova o que não é usado. No lugar de `any`, use o tipo certo ou `unknown` com verificação. |
| G3 | Conserte o código ou, se a regra de negócio mudou a pedido, o teste. Teste pulado também acusa. |
| G4 | Leve a consulta para um repositório e chame um serviço na rota. |
| G5 | Leia a variável em `api/src/config/env.ts` ou `web/src/config/env.ts` e receba o valor. |
| G6 | Passe ao serviço valores simples, não `req`, e lance `DomainError` em vez de um erro de HTTP. |
| G7 | Use o cliente de `api/src/integrations/ai-client.ts`. |
| G8 | Declare no front, em `web/src/api/`, o tipo da resposta que ele usa. |
| G9 | Passe o dado por parâmetro ou leve o que é comum para um terceiro arquivo. |
| G10 | Apague o arquivo, o export ou a dependência. Export usado só no próprio arquivo perde o `export`. |
| G11 | Leve a consulta para `api/src/repositories/`, também no worker. |
| G12 | Receba o endereço da configuração. Se ele muda de uma cópia para outra, quem o gera é `scripts/ambiente/env.mjs`. |
| G13 | Corrija a documentação: o caminho, sempre a partir da raiz, o script ou o hash citado não existe. |

Uma linha que diz `o gate não rodou` é a própria ferramenta quebrada, em geral por erro na configuração citada.

## Onde fica cada regra

- `scripts/gates/index.mjs`: roda as ferramentas e monta a lista final.
- `eslint.config.mjs` e `scripts/gates/regras-eslint.mjs`: G2, G5, G12 e parte da G8.
- `.dependency-cruiser.mjs`: G4, G6, G7, G8, G9 e G11.
- `api/knip.json` e `web/knip.json`: G10.
- `scripts/gates/documentacao.mjs`: G13. Os testes dela, em `scripts/gates/documentacao.test.mjs`, rodam junto.

## Mudar uma regra

Uma opção errada desliga uma regra em silêncio, e os gates continuam verdes. Por isso, depois de mexer em qualquer arquivo da lista acima, commite e rode o kit, que planta uma violação de cada regra e confere se ela é acusada:

```bash
bash kit-gates/verificar.sh . "npm run gates"
```

O kit planta um erro óbvio por regra, e regra que passa nele ainda pode ter lacuna. Regra escrita à mão precisa também de testes versionados, com variações do erro e textos legítimos que ela não pode acusar.

Regra nova pede um exemplo de violação em `kit-gates/violacoes/`, a motivação no `README.md` e uma linha na tabela acima.
