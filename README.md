# Novo Organograma — Guaratuba

Ferramenta interna e isolada (não acessa o banco da prefeitura) para:

1. **Construir a árvore do novo organograma** (níveis 2–4 sob os 19 órgãos fixos).
2. **Mapear os 1.312 setores antigos** para os novos (DE/PARA), com trabalho em lote por cluster de duplicados.
3. **Validar e exportar** `organograma_novo.csv` e `depara.csv` (UTF-8 com BOM, separador `;`).

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind 4
- SQLite via `node:sqlite` (nativo do Node 24 — zero dependência de banco)
- Auth por sessão (cookie httpOnly), papéis `admin` e `secretaria`

## Rodando

```bash
npm install
npm run seed   # importa seed_files/ (órgãos, LOA, 1.312 setores antigos) e cria o admin
npm run dev    # http://localhost:3000
```

Produção: `npm run build && npm start`. O banco fica em `data/organograma.db` (arquivo único — faça backup dele).

## Deploy no Railway

O app precisa de **Node 24** e **disco persistente** (SQLite) — não funciona em serverless (Vercel/Netlify).

1. Crie um repositório **privado** no GitHub e envie este projeto (`git push`).
2. Em [railway.app](https://railway.app): **New Project → Deploy from GitHub repo** e escolha o repositório.
3. No serviço criado, aba **Settings**:
   - **Start Command**: `npm run start:deploy` (roda o seed automaticamente na primeira subida)
   - Confirme que o build detectou Node 24 (o `engines` do package.json já pede; se preciso, crie a variável `NIXPACKS_NODE_VERSION=24`)
4. Aba **Volumes**: crie um volume e monte em **`/app/data`** — é onde vive o banco. Sem isso, os dados somem a cada deploy.
5. Aba **Settings → Networking**: **Generate Domain** para ter a URL pública (https).
6. Acesse a URL, entre com o admin e confira. Os logins das secretarias já são criados pelo seed.

**Backup em produção**: o banco é o arquivo `data/organograma.db` dentro do volume. Baixe-o periodicamente (ex.: via `railway ssh` + `cat`), ou me peça para adicionar um botão de download de backup na tela Export.

**Admin inicial:** `heitormatheus2003@gmail.com` / `admin123` (troque a senha criando outro admin e removendo este, ou altere via SQL).

Usuários das secretarias são criados pelo admin na tela **Export & Administração**, atribuindo os órgãos que cada um pode editar.

## Telas

| Rota | Função |
|---|---|
| `/` | Dashboard: progresso, cobertura de processos vivos, pendências por órgão |
| `/arvore` | Árvore do organograma novo: criar/editar/excluir setores, badges (folha/PD/DE-PARA) |
| `/depara` | **Tela principal**: filtros (órgão sugerido, cluster, "sob pai não usar", atividade, estado), seleção múltipla e atribuição de destino em lote |
| `/validacao` | Relatório de violações das regras 1–8, com filtro por órgão e paginação |
| `/atividade` | (admin) Trilha de auditoria: quem criou/editou/excluiu/mapeou e quando |
| `/usuarios` | (admin) Criar usuários, redefinir senhas, excluir acessos |
| `/export` | (admin) Download dos CSVs finais + backup completo do banco (.db) |

Qualquer usuário troca a própria senha pelo ícone de chave na barra lateral.

## Visão "meu trabalho"

- Usuários `secretaria` entram no DE/PARA e na Validação já filtrados em **"Meus órgãos"**, e o dashboard mostra o resumo "Seu trabalho".
- Na Árvore, cada secretaria só vê botões de criar/editar/excluir nos órgãos atribuídos a ela (o backend valida de qualquer forma).
- O órgão "dono" de um setor antigo é o **responsável definido pelo admin** (botão *definir responsável* no DE/PARA, disponível ao marcar linhas) ou, na falta dele, a sugestão automática da planilha. A atribuição manual sobrevive a re-execuções do seed (tabela `responsavel_antigo`).
- Login das secretarias: usuário simples (ex.: `saude`), sem formato de e-mail.

## Regras de validação implementadas

1. Código gerado automaticamente na máscara `00.00.00.00` (2 dígitos/nível, máx. 4 níveis).
2. Sigla única no organograma inteiro (inclui os 19 órgãos).
3. Processo Digital habilitado **apenas em folhas** — criar filho de folha habilitada desabilita o pai (com aviso).
4. Setor antigo com processos vivos (`doing+todo+stopped>0`) ou usuários **exige destino** que seja folha habilitada.
5. Setores 100% arquivados podem ficar "sem destino"; com atividade, apenas admin com justificativa.
6. Órgãos 30 e 90 (rubricas): bloqueado habilitar PD em seus setores.
7. Setor novo que não recebe DE/PARA exige justificativa (aviso na validação).
8. Aviso permanente no dashboard se passar de 200 setores.
9. Export bloqueado enquanto houver erros de validação (com opção consciente de "forçar").

## Seeds (`seed_files/`)

- `25_setores_municipio.csv` — extração dos 1.312 setores do sistema real
- `enriquecimento.csv` — gerado da planilha `DEPARA_Organograma_Trabalho.xlsx`: cluster de duplicados, flag "sob pai não usar" e órgão sugerido **já convertido da numeração LOA para a do novo organograma** (LOA 19/20/21 — subprefeituras/emendas — ficam sem sugestão, para triagem manual)
- `unidades_loa.csv` — unidades LOA para vínculo de assinatura de secretário

O seed é idempotente para as tabelas de referência e **não apaga** setores novos, mapeamentos nem usuários já criados.
