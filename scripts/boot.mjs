/**
 * Boot de produção (Railway/servidor): roda o seed e inicia o Next.
 * Uso: npm run start:deploy
 *
 * O seed roda em TODA subida porque é idempotente e preserva o trabalho feito:
 *   - orgao e unidade_loa usam UPSERT (não apagam nada, só criam/atualizam);
 *   - setor_antigo só é recarregado se ainda não houver nenhum mapeamento;
 *   - setor_novo, mapeamento e auditoria nunca são tocados;
 *   - usuários existentes são mantidos (senhas trocadas continuam valendo).
 * Assim, mudanças na lista de órgãos chegam à produção junto com o deploy,
 * sem ninguém precisar rodar comando no servidor.
 */
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

console.log(
  existsSync("data/organograma.db")
    ? "[boot] banco encontrado — rodando seed idempotente (mantém o trabalho já feito)…"
    : "[boot] banco não encontrado — rodando seed inicial…"
);
execSync("npm run seed", { stdio: "inherit" });

execSync("npm run start", { stdio: "inherit" });
