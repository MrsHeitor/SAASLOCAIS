/**
 * Boot de produção (Railway/servidor): roda o seed na primeira subida
 * (quando o banco ainda não existe no volume) e inicia o Next.
 * Uso: npm run start:deploy
 */
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";

if (!existsSync("data/organograma.db")) {
  console.log("[boot] banco não encontrado — rodando seed inicial…");
  execSync("npm run seed", { stdio: "inherit" });
} else {
  console.log("[boot] banco já existe — seed não é necessário.");
}

execSync("npm run start", { stdio: "inherit" });
