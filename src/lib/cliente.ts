"use client";

/** fetch JSON com tratamento de erro padronizado da API. */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    throw new Error(j?.erro ?? `Erro ${r.status}`);
  }
  return j as T;
}

export function fmtNum(n: number | null | undefined): string {
  return (n ?? 0).toLocaleString("pt-BR");
}

/** Converte datetime UTC do SQLite ("YYYY-MM-DD HH:MM:SS") para data/hora local pt-BR. */
export function fmtDataHora(sqliteUtc: string | null | undefined): string {
  if (!sqliteUtc) return "";
  const d = new Date(sqliteUtc.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return sqliteUtc;
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
}
