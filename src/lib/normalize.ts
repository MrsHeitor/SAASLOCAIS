/** Remove acentos, colapsa espaços e põe em maiúsculas. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/** Sigla: maiúscula, sem acento, sem espaços nas pontas. */
export function normalizeSigla(s: string): string {
  return normalizeName(s);
}

/** Detecta pais "lixo de conversão" pelo nome. */
export function isPaiNaoUsar(parentName: string | null | undefined): boolean {
  if (!parentName) return false;
  const n = normalizeName(parentName);
  return (
    n.includes("NAO USAR") ||
    n.includes("CONVERSAO") ||
    n.includes("ARQ_CONVERSAO")
  );
}
