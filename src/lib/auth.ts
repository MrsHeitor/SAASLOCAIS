import { cookies } from "next/headers";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { getDb, type Usuario } from "./db";

const COOKIE = "org_sessao";
const DIAS_SESSAO = 14;

export type SessaoUsuario = {
  id: number;
  nome: string;
  email: string;
  papel: "admin" | "secretaria";
  orgaosAtribuidos: string[]; // vazio p/ admin = todos
};

export async function login(email: string, senha: string): Promise<SessaoUsuario | null> {
  const db = getDb();
  const u = db
    .prepare("SELECT * FROM usuario WHERE email = ?")
    .get(email.trim().toLowerCase()) as unknown as Usuario | undefined;
  if (!u || !bcrypt.compareSync(senha, u.senha_hash)) return null;

  const token = crypto.randomBytes(32).toString("hex");
  const expira = new Date(Date.now() + DIAS_SESSAO * 864e5).toISOString();
  db.prepare("INSERT INTO sessao (token, usuario_id, expira_em) VALUES (?,?,?)").run(
    token, u.id, expira
  );
  // higiene: remove sessões vencidas
  db.prepare("DELETE FROM sessao WHERE expira_em < datetime('now')").run();

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: DIAS_SESSAO * 86400,
    path: "/",
  });
  return toSessao(u);
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) getDb().prepare("DELETE FROM sessao WHERE token = ?").run(token);
  jar.delete(COOKIE);
}

export async function usuarioAtual(): Promise<SessaoUsuario | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const u = db
    .prepare(
      `SELECT u.* FROM sessao s JOIN usuario u ON u.id = s.usuario_id
       WHERE s.token = ? AND s.expira_em >= datetime('now')`
    )
    .get(token) as unknown as Usuario | undefined;
  return u ? toSessao(u) : null;
}

/** Lança se não autenticado. Use nos route handlers. */
export async function exigirUsuario(): Promise<SessaoUsuario> {
  const u = await usuarioAtual();
  if (!u) throw new AuthError(401, "Não autenticado");
  return u;
}

/** Lança se não for admin. */
export async function exigirAdmin(): Promise<SessaoUsuario> {
  const u = await exigirUsuario();
  if (u.papel !== "admin") throw new AuthError(403, "Apenas administradores");
  return u;
}

/** true se o usuário pode editar conteúdo do órgão informado. */
export function podeEditarOrgao(u: SessaoUsuario, orgaoCode: string): boolean {
  if (u.papel === "admin") return true;
  return u.orgaosAtribuidos.includes(orgaoCode);
}

export class AuthError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

function toSessao(u: Usuario): SessaoUsuario {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    papel: u.papel,
    orgaosAtribuidos: u.orgaos_atribuidos
      ? u.orgaos_atribuidos.split(",").map((s) => s.trim()).filter(Boolean)
      : [],
  };
}
