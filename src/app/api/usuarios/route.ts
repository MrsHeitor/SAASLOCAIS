import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { exigirAdmin, usuarioAtual } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { RegraError } from "@/lib/organograma";
import { registrarAuditoria } from "@/lib/auditoria";

export async function GET() {
  return comErros(async () => {
    const u = await usuarioAtual();
    if (!u) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });
    // não-admin só enxerga a si mesmo (usado pelo header da UI)
    if (u.papel !== "admin") return NextResponse.json({ usuarios: [u], eu: u });
    const usuarios = getDb()
      .prepare("SELECT id, nome, email, papel, orgaos_atribuidos, criado_em FROM usuario ORDER BY nome")
      .all();
    return NextResponse.json({ usuarios, eu: u });
  });
}

export async function POST(request: Request) {
  return comErros(async () => {
    const admin = await exigirAdmin();
    const b = await request.json();
    const nome = String(b.nome ?? "").trim();
    const email = String(b.email ?? "").trim().toLowerCase();
    const senha = String(b.senha ?? "");
    const papel = b.papel === "admin" ? "admin" : "secretaria";
    const orgaos = Array.isArray(b.orgaosAtribuidos)
      ? b.orgaosAtribuidos.map(String).join(",")
      : String(b.orgaosAtribuidos ?? "");
    if (!nome || !email || senha.length < 6) {
      throw new RegraError("Informe nome, email e senha (mín. 6 caracteres)");
    }
    const db = getDb();
    const existe = db.prepare("SELECT id FROM usuario WHERE email = ?").get(email);
    if (existe) throw new RegraError("Já existe usuário com esse email");
    db.prepare(
      "INSERT INTO usuario (nome, email, senha_hash, papel, orgaos_atribuidos) VALUES (?,?,?,?,?)"
    ).run(nome, email, bcrypt.hashSync(senha, 10), papel, orgaos);
    registrarAuditoria(admin.email, "criou usuário", email, `${nome} (${papel}${orgaos ? `, órgãos ${orgaos}` : ""})`);
    return NextResponse.json({ ok: true }, { status: 201 });
  });
}
