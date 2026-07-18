import { NextResponse } from "next/server";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb } from "@/lib/db";
import { exigirAdmin } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { registrarAuditoria } from "@/lib/auditoria";

/**
 * GET (admin): baixa um snapshot consistente do banco inteiro (setores novos,
 * mapeamentos, usuários, auditoria). Usa VACUUM INTO, que gera uma cópia
 * íntegra mesmo com o servidor em uso (WAL).
 */
export async function GET() {
  return comErros(async () => {
    const admin = await exigirAdmin();
    const db = getDb();

    const tmp = path.join(os.tmpdir(), `organograma-backup-${Date.now()}.db`);
    // caminho vai dentro de literal SQL — normaliza separadores e escapa aspas
    const tmpSql = tmp.replace(/\\/g, "/").replace(/'/g, "''");
    db.exec(`VACUUM INTO '${tmpSql}'`);

    try {
      const bytes = fs.readFileSync(tmp);
      const stamp = new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "h");
      registrarAuditoria(admin.email, "baixou backup", null, `${(bytes.length / 1024 / 1024).toFixed(1)} MB`);
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="organograma-backup-${stamp}.db"`,
        },
      });
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  });
}
