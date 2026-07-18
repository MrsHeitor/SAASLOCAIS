import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb, type Usuario } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { RegraError } from "@/lib/organograma";
import { registrarAuditoria } from "@/lib/auditoria";

/** POST { senhaAtual, senhaNova } — o usuário logado troca a própria senha. */
export async function POST(request: Request) {
  return comErros(async () => {
    const u = await exigirUsuario();
    const b = await request.json();
    const senhaAtual = String(b.senhaAtual ?? "");
    const senhaNova = String(b.senhaNova ?? "");
    if (senhaNova.length < 6) {
      throw new RegraError("A nova senha precisa ter pelo menos 6 caracteres");
    }
    const db = getDb();
    const row = db.prepare("SELECT * FROM usuario WHERE id = ?").get(u.id) as
      | Usuario
      | undefined;
    if (!row || !bcrypt.compareSync(senhaAtual, row.senha_hash)) {
      throw new RegraError("Senha atual incorreta");
    }
    db.prepare("UPDATE usuario SET senha_hash = ? WHERE id = ?").run(
      bcrypt.hashSync(senhaNova, 10),
      u.id
    );
    registrarAuditoria(u.email, "trocou a própria senha");
    return NextResponse.json({ ok: true });
  });
}
