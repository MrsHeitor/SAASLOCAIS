/**
 * Trilha de auditoria: registra quem fez o quê (criou/editou/excluiu setor,
 * mapeou/desfez DE/PARA, definiu responsável, criou usuário).
 */
import { getDb } from "./db";

export type EventoAuditoria = {
  id: number;
  quando: string; // UTC (datetime do SQLite)
  usuario: string;
  acao: string;
  alvo: string | null;
  detalhe: string | null;
};

export function registrarAuditoria(
  usuario: string,
  acao: string,
  alvo?: string | null,
  detalhe?: string | null
): void {
  getDb()
    .prepare("INSERT INTO auditoria (usuario, acao, alvo, detalhe) VALUES (?,?,?,?)")
    .run(usuario, acao, alvo ?? null, detalhe ?? null);
}

export function listarAuditoria(limite = 400): EventoAuditoria[] {
  return getDb()
    .prepare("SELECT * FROM auditoria ORDER BY id DESC LIMIT ?")
    .all(limite) as unknown as EventoAuditoria[];
}

/** Resume uma lista de nomes para caber no campo detalhe. */
export function resumirNomes(nomes: string[], max = 8): string {
  const vis = nomes.slice(0, max).join(", ");
  const resto = nomes.length - max;
  return resto > 0 ? `${vis} e mais ${resto}` : vis;
}
