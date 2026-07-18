import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb, type Usuario } from "@/lib/db";
import { exigirAdmin } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { RegraError } from "@/lib/organograma";
import { registrarAuditoria } from "@/lib/auditoria";

type Ctx = { params: Promise<{ id: string }> };

function obterUsuario(id: number): Usuario | undefined {
  return getDb().prepare("SELECT * FROM usuario WHERE id = ?").get(id) as
    | Usuario
    | undefined;
}

/** PATCH { senha } — (admin) redefine a senha de um usuário. */
export async function PATCH(request: Request, ctx: Ctx) {
  return comErros(async () => {
    const admin = await exigirAdmin();
    const { id } = await ctx.params;
    const alvo = obterUsuario(Number(id));
    if (!alvo) throw new RegraError("Usuário não encontrado");
    const b = await request.json();
    const senha = String(b.senha ?? "");
    if (senha.length < 6) {
      throw new RegraError("A senha precisa ter pelo menos 6 caracteres");
    }
    getDb()
      .prepare("UPDATE usuario SET senha_hash = ? WHERE id = ?")
      .run(bcrypt.hashSync(senha, 10), alvo.id);
    registrarAuditoria(admin.email, "redefiniu senha", alvo.email);
    return NextResponse.json({ ok: true });
  });
}

/** DELETE — (admin) exclui um usuário (não o próprio). */
export async function DELETE(_request: Request, ctx: Ctx) {
  return comErros(async () => {
    const admin = await exigirAdmin();
    const { id } = await ctx.params;
    const alvo = obterUsuario(Number(id));
    if (!alvo) throw new RegraError("Usuário não encontrado");
    if (alvo.id === admin.id) {
      throw new RegraError("Você não pode excluir o próprio usuário");
    }
    // sessões caem em cascata (FK ON DELETE CASCADE)
    getDb().prepare("DELETE FROM usuario WHERE id = ?").run(alvo.id);
    registrarAuditoria(admin.email, "excluiu usuário", alvo.email, alvo.nome);
    return NextResponse.json({ ok: true });
  });
}
