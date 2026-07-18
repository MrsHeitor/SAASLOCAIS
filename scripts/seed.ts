/**
 * Seed do banco: órgãos, unidades LOA, 1.312 setores antigos (CSV + enriquecimento
 * da planilha DE/PARA) e usuário admin inicial.
 *
 * Uso: npm run seed
 * Idempotente: apaga e recarrega as tabelas de seed (orgao, unidade_loa, setor_antigo).
 * Não toca em setor_novo / mapeamento / usuario existentes (exceto criar o admin se faltar).
 */
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import bcrypt from "bcryptjs";
import { getDb } from "../src/lib/db";
import { normalizeName, isPaiNaoUsar } from "../src/lib/normalize";

const SEED_DIR = path.join(process.cwd(), "seed_files");

// Órgãos do NOVO organograma (nível 1, já cadastrados no sistema real) + órgão LOA correspondente
const ORGAOS: Array<[code: string, sigla: string, nome: string, orgaoLoa: string | null]> = [
  ["01", "GAB", "GABINETE DO PREFEITO", "01"],
  ["02", "SMA", "SECRETARIA MUNICIPAL DA ADMINISTRACAO", "03"],
  ["03", "SMFP", "SECRETARIA MUNICIPAL DAS FINANCAS E DO PLANEJAMENTO", "04"],
  ["04", "SMS", "SECRETARIA MUNICIPAL DA SAUDE", "05"],
  ["05", "SME", "SECRETARIA MUNICIPAL DA EDUCACÃO", "06"],
  ["06", "SMAS", "SECRETARIA MUNICIPAL DE ASSISTÊNCIA SOCIAL", "07"],
  ["07", "SMCT", "SECRETARIA MUNICIPAL DA CULTURA E DO TURISMO", "08"],
  ["08", "SMEL", "SECRETARIA MUNICIPAL DO ESPORTE E LAZER", "09"],
  ["09", "SMP", "SECRETARIA MUNICIPAL DA PESCA", "10"],
  ["10", "SMMA", "SECRETARIA MUNICIPAL DO MEIO AMBIENTE", "11"],
  ["11", "SMIO", "SECRETARIA MUNICIPAL DA INFRAESTRUTURA E OBRAS", "12"],
  ["12", "SMST", "SECRETARIA MUNICIPAL DA SEGURANCA E TRANSITO", "13"],
  ["13", "SMU", "SECRETARIA MUNICIPAL DO URBANISMO", "14"],
  ["14", "SMH", "SECRETARIA MUNICIPAL DA HABITACÃO", "15"],
  ["15", "AGRI", "SECRETARIA MUNICIPAL DE AGRICULTURA", "22"],
  ["16", "P-GERAL", "PROCURADORIA GERAL", "16"],
  ["17", "P-FISCAL", "PROCURADORIA FISCAL", "17"],
  ["30", "ENC-ESPECIAIS", "ENCARGOS ESPECIAIS", "30"],
  ["90", "RES-CONTI", "RESERVA DE CONTINGENCIA", "90"],
];

function bool(v: string): number {
  return String(v).trim().toLowerCase() === "true" ? 1 : 0;
}
function int(v: string): number {
  const n = parseInt(String(v).trim(), 10);
  return Number.isFinite(n) ? n : 0;
}

function main() {
  const db = getDb();

  // ---------- órgãos ----------
  db.exec("DELETE FROM orgao");
  const insOrgao = db.prepare(
    "INSERT INTO orgao (code, sigla, nome, orgao_loa) VALUES (?,?,?,?)"
  );
  for (const [code, sigla, nome, loa] of ORGAOS) insOrgao.run(code, sigla, nome, loa);
  console.log(`orgao: ${ORGAOS.length}`);

  // ---------- unidades LOA ----------
  db.exec("DELETE FROM unidade_loa");
  const unidadesRaw = fs.readFileSync(path.join(SEED_DIR, "unidades_loa.csv"), "utf-8");
  const unidades = parse(unidadesRaw, { columns: true, delimiter: ";", bom: true }) as Array<
    Record<string, string>
  >;
  const insUn = db.prepare(
    "INSERT INTO unidade_loa (orgao_unidade, unidade, obs) VALUES (?,?,?)"
  );
  for (const u of unidades) insUn.run(u.orgao_unidade, u.unidade, u.obs || null);
  console.log(`unidade_loa: ${unidades.length}`);

  // ---------- enriquecimento (planilha DE/PARA) ----------
  const enrRaw = fs.readFileSync(path.join(SEED_DIR, "enriquecimento.csv"), "utf-8");
  const enr = parse(enrRaw, { columns: true, delimiter: ";", bom: true }) as Array<
    Record<string, string>
  >;
  const enrById = new Map(enr.map((e) => [e.id, e]));
  console.log(`enriquecimento: ${enr.length}`);

  // ---------- setores antigos ----------
  const csvRaw = fs.readFileSync(path.join(SEED_DIR, "25_setores_municipio.csv"), "utf-8");
  const setores = parse(csvRaw, { columns: true, bom: true }) as Array<Record<string, string>>;

  // clusters de duplicados por nome normalizado (fallback caso a planilha não tenha o id)
  const byNorm = new Map<string, string[]>();
  for (const s of setores) {
    const k = normalizeName(s.name);
    byNorm.set(k, [...(byNorm.get(k) ?? []), s.id]);
  }

  db.exec("DELETE FROM setor_antigo");
  const insSetor = db.prepare(`
    INSERT INTO setor_antigo (
      id, code, acronym, name, parent_id, parent_name,
      active, deleted, visible, processo_digital_visible,
      usuarios, doing, todo, stopped, archived,
      cluster_dup, sob_pai_nao_usar, orgao_sugerido
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  let nCluster = 0, nSobPai = 0, nSugerido = 0;
  db.exec("BEGIN");
  try {
    for (const s of setores) {
      const e = enrById.get(s.id);
      // cluster: prioriza o id curado da planilha; senão calcula por nome normalizado
      let cluster: string | null = e?.cluster_dup || null;
      if (!cluster) {
        const peers = byNorm.get(normalizeName(s.name))!;
        if (peers.length > 1) cluster = `NORM-${normalizeName(s.name)}`;
      }
      const sobPai = e ? int(e.sob_pai_nao_usar) : (isPaiNaoUsar(s.parent_name) ? 1 : 0);
      const sugerido = e?.orgao_sugerido || null;
      if (cluster) nCluster++;
      if (sobPai) nSobPai++;
      if (sugerido) nSugerido++;
      insSetor.run(
        s.id, s.code || null, s.acronym || null, s.name, s.parent_id || null,
        s.parent_name || null, bool(s.active), bool(s.deleted), bool(s.visible),
        bool(s.processo_digital_visible), int(s.usuarios), int(s.doing), int(s.todo),
        int(s.stopped), int(s.archived), cluster, sobPai, sugerido
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  console.log(
    `setor_antigo: ${setores.length} (em cluster: ${nCluster}, sob pai não-usar: ${nSobPai}, com órgão sugerido: ${nSugerido})`
  );

  // ---------- admin inicial ----------
  const email = "heitormatheus2003@gmail.com";
  const existe = db.prepare("SELECT id FROM usuario WHERE email = ?").get(email);
  if (!existe) {
    db.prepare(
      "INSERT INTO usuario (nome, email, senha_hash, papel, orgaos_atribuidos) VALUES (?,?,?,?,?)"
    ).run("Administrador TI", email, bcrypt.hashSync("admin123", 10), "admin", "");
    console.log(`usuario admin criado: ${email} (senha provisória: admin123)`);
  } else {
    console.log("usuario admin já existe — mantido");
  }

  console.log("Seed concluído.");
}

main();
