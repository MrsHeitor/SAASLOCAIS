import { NextResponse } from "next/server";
import { exigirAdmin } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { listarAuditoria } from "@/lib/auditoria";

/** GET (admin): últimos eventos da trilha de auditoria. */
export async function GET() {
  return comErros(async () => {
    await exigirAdmin();
    return NextResponse.json({ eventos: listarAuditoria(400) });
  });
}
