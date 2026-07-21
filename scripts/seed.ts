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
  // Subprefeituras regionais — órgãos normais (setores podem ter Processo Digital).
  // Código do site = código LOA real, para não confundir.
  ["19", "SUB-CUBATAO", "SUBPREFEITURA REGIONAL DO CUBATÃO", "19"],
  ["20", "SUB-COROADOS", "SUBPREFEITURA REGIONAL DO COROADOS", "20"],
  ["30", "ENC-ESPECIAIS", "ENCARGOS ESPECIAIS", "30"],
  ["90", "RES-CONTI", "RESERVA DE CONTINGENCIA", "90"],
  // Técnico residente da Elotech — não é unidade orçamentária, por isso sem órgão LOA.
  ["99", "HEITOR-TEC RESIDENTE ELOTECH", "HEITOR - TECNICO RESIDENTE - ELOTECH", null],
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
  // UPSERT em vez de DELETE+INSERT: setor_novo.orgao_code e responsavel_antigo.orgao_code
  // referenciam orgao(code), então apagar a tabela violaria a FK num banco já em uso.
  const insOrgao = db.prepare(`
    INSERT INTO orgao (code, sigla, nome, orgao_loa) VALUES (?,?,?,?)
    ON CONFLICT(code) DO UPDATE SET
      sigla = excluded.sigla, nome = excluded.nome, orgao_loa = excluded.orgao_loa
  `);
  for (const [code, sigla, nome, loa] of ORGAOS) insOrgao.run(code, sigla, nome, loa);
  console.log(`orgao: ${ORGAOS.length} (upsert)`);

  // ---------- unidades LOA ----------
  // idem: setor_novo.unidade_loa referencia unidade_loa(orgao_unidade).
  const unidadesRaw = fs.readFileSync(path.join(SEED_DIR, "unidades_loa.csv"), "utf-8");
  const unidades = parse(unidadesRaw, { columns: true, delimiter: ";", bom: true }) as Array<
    Record<string, string>
  >;
  const insUn = db.prepare(`
    INSERT INTO unidade_loa (orgao_unidade, unidade, obs) VALUES (?,?,?)
    ON CONFLICT(orgao_unidade) DO UPDATE SET
      unidade = excluded.unidade, obs = excluded.obs
  `);
  for (const u of unidades) insUn.run(u.orgao_unidade, u.unidade, u.obs || null);
  console.log(`unidade_loa: ${unidades.length} (upsert)`);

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

  // proteção: recarregar setor_antigo com mapeamentos existentes violaria a FK
  // e apagaria referências do trabalho já feito — nesse caso, pula a recarga
  const nMap = (db.prepare("SELECT COUNT(*) n FROM mapeamento").get() as { n: number }).n;
  if (nMap > 0) {
    console.log(
      `setor_antigo: recarga PULADA — existem ${nMap} mapeamentos no banco. ` +
      `(Para forçar, apague os mapeamentos antes.)`
    );
    criarUsuarios(db);
    console.log("Seed concluído.");
    return;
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

  criarUsuarios(db);
  console.log("Seed concluído.");
}

/** Admin inicial + logins das secretarias (idempotente: só cria os que faltam). */
function criarUsuarios(db: ReturnType<typeof getDb>) {
  const ins = db.prepare(
    "INSERT INTO usuario (nome, email, senha_hash, papel, orgaos_atribuidos) VALUES (?,?,?,?,?)"
  );
  const existe = (email: string) =>
    db.prepare("SELECT id FROM usuario WHERE email = ?").get(email);

  const admin = "heitormatheus2003@gmail.com";
  if (!existe(admin)) {
    ins.run("Administrador TI", admin, bcrypt.hashSync("admin123", 10), "admin", "");
    console.log(`usuario admin criado: ${admin} (senha provisória: admin123)`);
  } else {
    console.log("usuario admin já existe — mantido");
  }

  // login = nome simples da secretaria; senha = `${login}2026@`
  const SECRETARIAS: Array<[login: string, nome: string, orgao: string]> = [
    ["gabinete", "Gabinete do Prefeito", "01"],
    ["administracao", "Secretaria da Administração", "02"],
    ["financas", "Secretaria das Finanças e do Planejamento", "03"],
    ["saude", "Secretaria da Saúde", "04"],
    ["educacao", "Secretaria da Educação", "05"],
    ["assistencia", "Secretaria de Assistência Social", "06"],
    ["cultura", "Secretaria da Cultura e do Turismo", "07"],
    ["esporte", "Secretaria do Esporte e Lazer", "08"],
    ["pesca", "Secretaria da Pesca", "09"],
    ["meioambiente", "Secretaria do Meio Ambiente", "10"],
    ["infraestrutura", "Secretaria da Infraestrutura e Obras", "11"],
    ["seguranca", "Secretaria da Segurança e Trânsito", "12"],
    ["urbanismo", "Secretaria do Urbanismo", "13"],
    ["habitacao", "Secretaria da Habitação", "14"],
    ["agricultura", "Secretaria de Agricultura", "15"],
    ["procuradoria", "Procuradoria Geral", "16"],
    ["procuradoriafiscal", "Procuradoria Fiscal", "17"],
  ];
  let criados = 0;
  for (const [login, nome, orgao] of SECRETARIAS) {
    if (existe(login)) continue;
    ins.run(nome, login, bcrypt.hashSync(`${login}2026@`, 10), "secretaria", orgao);
    criados++;
  }
  console.log(`usuarios das secretarias: ${criados} criado(s), ${SECRETARIAS.length - criados} já existiam`);
}

main();
