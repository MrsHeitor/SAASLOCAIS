"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SearchX, CheckSquare, XSquare, Undo2, Ban, Info, X, ChevronDown, ChevronRight,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import SearchBar from "@/components/ui/SearchBar";
import EmptyState from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { TableShell, Th, Td } from "@/components/ui/TableShell";
import { useToast } from "@/components/ui/Toast";
import { api, fmtNum, fmtDataHora } from "@/lib/cliente";

type Antigo = {
  id: string;
  code: string | null;
  acronym: string | null;
  name: string;
  parent_name: string | null;
  usuarios: number;
  doing: number;
  todo: number;
  stopped: number;
  archived: number;
  cluster_dup: string | null;
  sob_pai_nao_usar: number;
  orgao_sugerido: string | null;
  orgao_responsavel: string | null;
  orgao_efetivo: string | null;
  setor_novo_id: number | null;
  sem_destino: number | null;
  justificativa: string | null;
  mapeado_por: string | null;
  mapeado_em: string | null;
  destino_code: string | null;
  destino_sigla: string | null;
  destino_nome: string | null;
};

type Eu = { papel: "admin" | "secretaria"; orgaosAtribuidos: string[] };

type SetorNovo = {
  id: number;
  code: string;
  sigla: string;
  nome: string;
  orgao_code: string;
  habilita_pd: number;
  n_filhos: number;
};

type Orgao = { code: string; sigla: string; nome: string };

type FiltroEstado = "todos" | "pendentes" | "mapeados" | "sem_destino";
type FiltroVivos = "todos" | "vivos" | "arquivados";

const selectCls =
  "h-9 rounded-lg border border-border bg-surface px-2.5 text-sm transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export default function DeParaPage() {
  const toast = useToast();
  const [carregado, setCarregado] = useState(false);
  const [antigos, setAntigos] = useState<Antigo[]>([]);
  const [setoresNovos, setSetoresNovos] = useState<SetorNovo[]>([]);
  const [orgaos, setOrgaos] = useState<Orgao[]>([]);
  const [eu, setEu] = useState<Eu | null>(null);
  const primeiraCarga = useRef(true);

  // filtros
  const [busca, setBusca] = useState("");
  const [fOrgao, setFOrgao] = useState("");
  const [fEstado, setFEstado] = useState<FiltroEstado>("pendentes");
  const [fVivos, setFVivos] = useState<FiltroVivos>("todos");
  const [fCluster, setFCluster] = useState("");
  const [fSoRepetidos, setFSoRepetidos] = useState(false);
  const [fSobPai, setFSobPai] = useState(false);

  // seleção e ação em lote
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [painelSelAberto, setPainelSelAberto] = useState(true);
  const [destinoBusca, setDestinoBusca] = useState("");
  const [aplicando, setAplicando] = useState(false);
  const [modalSemDestino, setModalSemDestino] = useState(false);
  const [justificativa, setJustificativa] = useState("");
  const [modalResponsavel, setModalResponsavel] = useState(false);
  const [orgaoResponsavel, setOrgaoResponsavel] = useState("");

  const carregar = useCallback(async () => {
    const [a, arv, us] = await Promise.all([
      api<{ antigos: Antigo[] }>("/api/antigos"),
      api<{ orgaos: Orgao[]; setores: SetorNovo[] }>("/api/arvore"),
      api<{ eu: Eu }>("/api/usuarios"),
    ]);
    setAntigos(a.antigos);
    setOrgaos(arv.orgaos);
    setSetoresNovos(arv.setores);
    setEu(us.eu);
    // secretaria já entra vendo só o que é dela
    if (primeiraCarga.current) {
      primeiraCarga.current = false;
      if (us.eu.papel === "secretaria" && (us.eu.orgaosAtribuidos?.length ?? 0) > 0) {
        setFOrgao("__meus__");
      }
    }
    setCarregado(true);
  }, []);

  useEffect(() => {
    carregar().catch((e) => toast("erro", e.message));
  }, [carregar, toast]);

  // quantos setores antigos têm o mesmo nome (cluster de duplicados)
  const clusterCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of antigos) if (a.cluster_dup) m.set(a.cluster_dup, (m.get(a.cluster_dup) ?? 0) + 1);
    return m;
  }, [antigos]);

  /** Setores marcados, com o peso que estão levando — para conferir antes de aplicar. */
  const selecionados = useMemo(
    () => antigos.filter((a) => sel.has(a.id)),
    [antigos, sel]
  );

  const totaisSelecionados = useMemo(
    () =>
      selecionados.reduce(
        (acc, a) => ({
          proc: acc.proc + a.doing + a.todo + a.stopped,
          usuarios: acc.usuarios + a.usuarios,
        }),
        { proc: 0, usuarios: 0 }
      ),
    [selecionados]
  );

  const filtrados = useMemo(() => {
    const q = busca.trim().toUpperCase();
    const meus = new Set(eu?.orgaosAtribuidos ?? []);
    const lista = antigos.filter((a) => {
      if (fOrgao === "__sem__") {
        if (a.orgao_efetivo) return false;
      } else if (fOrgao === "__meus__") {
        if (!a.orgao_efetivo || !meus.has(a.orgao_efetivo)) return false;
      } else if (fOrgao && a.orgao_efetivo !== fOrgao) return false;

      const vivo = a.doing + a.todo + a.stopped > 0 || a.usuarios > 0;
      if (fVivos === "vivos" && !vivo) return false;
      if (fVivos === "arquivados" && vivo) return false;

      const mapeado = a.setor_novo_id != null || a.sem_destino === 1;
      if (fEstado === "pendentes" && mapeado) return false;
      if (fEstado === "mapeados" && a.setor_novo_id == null) return false;
      if (fEstado === "sem_destino" && a.sem_destino !== 1) return false;

      if (fCluster && a.cluster_dup !== fCluster) return false;
      if (fSoRepetidos && (!a.cluster_dup || (clusterCount.get(a.cluster_dup) ?? 0) < 2)) return false;
      if (fSobPai && a.sob_pai_nao_usar !== 1) return false;

      if (q) {
        const alvo = `${a.name} ${a.acronym ?? ""} ${a.parent_name ?? ""}`.toUpperCase();
        if (!alvo.includes(q)) return false;
      }
      return true;
    });
    // mais importantes primeiro: mais processos ativos, depois mais usuários, depois nome
    return lista.sort((x, y) => {
      const ax = x.doing + x.todo + x.stopped;
      const ay = y.doing + y.todo + y.stopped;
      if (ax !== ay) return ay - ax;
      if (x.usuarios !== y.usuarios) return y.usuarios - x.usuarios;
      return x.name.localeCompare(y.name, "pt-BR");
    });
  }, [antigos, busca, fOrgao, fEstado, fVivos, fCluster, fSoRepetidos, fSobPai, clusterCount, eu]);

  // nome legível do cluster ativo (para o aviso "mostrando só os iguais a…")
  const nomeClusterAtivo = useMemo(() => {
    if (!fCluster) return null;
    for (const a of antigos) {
      if (a.cluster_dup === fCluster && a.name.trim()) return a.name.trim();
    }
    return "(setores sem nome)";
  }, [antigos, fCluster]);

  const siglaOrgao = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of orgaos) m.set(o.code, o.sigla);
    return m;
  }, [orgaos]);

  const destinosCandidatos = useMemo(() => {
    const q = destinoBusca.trim().toUpperCase();
    // apenas folhas com PD habilitado (regra 4)
    const folhas = setoresNovos.filter((s) => s.n_filhos === 0 && s.habilita_pd === 1);
    if (!q) return folhas.slice(0, 30);
    return folhas
      .filter((s) => `${s.code} ${s.sigla} ${s.nome}`.toUpperCase().includes(q))
      .slice(0, 30);
  }, [setoresNovos, destinoBusca]);

  function alternarSel(id: string) {
    setSel((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function selecionarTodosFiltrados() {
    setSel(new Set(filtrados.map((a) => a.id)));
  }

  async function aplicarDestino(setorNovoId: number) {
    if (sel.size === 0) return;
    setAplicando(true);
    try {
      const r = await api<{ atribuidos: number }>("/api/mapeamentos", {
        method: "POST",
        body: JSON.stringify({ acao: "atribuir", ids: [...sel], setorNovoId }),
      });
      await carregar();
      setSel(new Set());
      toast("sucesso", `${r.atribuidos} setor(es) mapeado(s).`);
    } catch (e) {
      toast("erro", (e as Error).message);
    } finally {
      setAplicando(false);
    }
  }

  async function confirmarSemDestino() {
    setAplicando(true);
    try {
      const r = await api<{ marcados: number }>("/api/mapeamentos", {
        method: "POST",
        body: JSON.stringify({ acao: "sem_destino", ids: [...sel], justificativa }),
      });
      await carregar();
      setSel(new Set());
      setModalSemDestino(false);
      setJustificativa("");
      toast("sucesso", `${r.marcados} setor(es) marcados sem destino.`);
    } catch (e) {
      toast("erro", (e as Error).message);
    } finally {
      setAplicando(false);
    }
  }

  async function removerMapeamentos() {
    if (sel.size === 0) return;
    setAplicando(true);
    try {
      const r = await api<{ removidos: number }>("/api/mapeamentos", {
        method: "POST",
        body: JSON.stringify({ acao: "remover", ids: [...sel] }),
      });
      await carregar();
      setSel(new Set());
      toast("sucesso", `${r.removidos} mapeamento(s) removido(s).`);
    } catch (e) {
      toast("erro", (e as Error).message);
    } finally {
      setAplicando(false);
    }
  }

  async function confirmarResponsavel() {
    setAplicando(true);
    try {
      const r = await api<{ atualizados: number }>("/api/antigos", {
        method: "POST",
        body: JSON.stringify({ ids: [...sel], orgao: orgaoResponsavel || null }),
      });
      await carregar();
      setSel(new Set());
      setModalResponsavel(false);
      toast(
        "sucesso",
        orgaoResponsavel
          ? `${r.atualizados} setor(es) atribuídos ao órgão ${orgaoResponsavel}.`
          : `Responsável removido de ${r.atualizados} setor(es).`
      );
    } catch (e) {
      toast("erro", (e as Error).message);
    } finally {
      setAplicando(false);
    }
  }

  const totalMapeados = antigos.filter((a) => a.setor_novo_id != null || a.sem_destino === 1).length;

  return (
    <AppShell
      titulo="DE/PARA"
      subtitulo={
        carregado
          ? `${fmtNum(totalMapeados)} de ${fmtNum(antigos.length)} setores antigos resolvidos · ${fmtNum(filtrados.length)} na lista atual`
          : "Mapeamento dos setores antigos para o novo organograma"
      }
    >
      {!carregado && <PageSkeleton />}
      {carregado && (
        <div className="space-y-3 animate-fade-in">
          {/* Painel de filtros */}
          <div
            className="bg-surface rounded-[12px] border border-border shadow-[var(--shadow-card)] p-3
              flex flex-wrap gap-2 items-center"
            role="group"
            aria-label="Filtros"
          >
            <SearchBar
              valor={busca}
              onMudar={setBusca}
              placeholder="Buscar nome, sigla ou pai…"
              className="w-64"
            />
            <select
              value={fOrgao}
              onChange={(e) => setFOrgao(e.target.value)}
              aria-label="Filtrar por órgão responsável"
              className={selectCls}
            >
              <option value="">Órgão: todos</option>
              {eu?.papel === "secretaria" && (eu.orgaosAtribuidos?.length ?? 0) > 0 && (
                <option value="__meus__">Meus órgãos</option>
              )}
              <option value="__sem__">— sem responsável definido —</option>
              {orgaos.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.code} {o.sigla}
                </option>
              ))}
            </select>
            <select
              value={fEstado}
              onChange={(e) => setFEstado(e.target.value as FiltroEstado)}
              aria-label="Filtrar por estado"
              className={selectCls}
            >
              <option value="todos">Estado: todos</option>
              <option value="pendentes">Pendentes</option>
              <option value="mapeados">Mapeados</option>
              <option value="sem_destino">Sem destino</option>
            </select>
            <select
              value={fVivos}
              onChange={(e) => setFVivos(e.target.value as FiltroVivos)}
              aria-label="Filtrar por atividade"
              className={selectCls}
            >
              <option value="todos">Atividade: todos</option>
              <option value="vivos">Com processos/usuários</option>
              <option value="arquivados">100% arquivados</option>
            </select>
            <label
              className="flex items-center gap-1.5 text-sm text-muted"
              title="Mostra apenas setores cujo nome se repete no sistema antigo — eles podem ser mapeados todos de uma vez"
            >
              <input
                type="checkbox"
                checked={fSoRepetidos}
                onChange={(e) => setFSoRepetidos(e.target.checked)}
                className="rounded border-border"
              />
              só nomes repetidos
            </label>
            <label
              className="flex items-center gap-1.5 text-sm text-muted"
              title="Setores que no sistema antigo estão dentro de pastas marcadas como NÃO USAR / conversão"
            >
              <input
                type="checkbox"
                checked={fSobPai}
                onChange={(e) => setFSobPai(e.target.checked)}
                className="rounded border-border"
              />
              sob pasta “NÃO USAR”
            </label>
            {fCluster && (
              <span className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-800 max-w-full">
                <span className="truncate">
                  mostrando só os iguais a “{nomeClusterAtivo}”
                </span>
                <button
                  onClick={() => setFCluster("")}
                  aria-label="Limpar filtro de nomes iguais"
                  className="p-0.5 rounded hover:bg-blue-100"
                >
                  <X className="w-3.5 h-3.5" aria-hidden />
                </button>
              </span>
            )}
          </div>

          {/* Como funciona (ajuda rápida) */}
          <div className="bg-blue-50/60 border border-blue-100 rounded-[12px] px-3 py-2.5 flex items-start gap-2 text-[13px] text-slate-600">
            <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden />
            <p>
              <strong className="font-semibold text-slate-700">Como funciona:</strong>{" "}
              1) marque na lista os setores antigos que são a mesma coisa · 2) na barra escura,
              busque o setor novo que vai recebê-los e clique nele · pronto, o destino aparece na
              última coluna. Use <em>“ver iguais”</em> para juntar setores de mesmo nome e resolver
              todos de uma vez.
            </p>
          </div>

          {/* Barra de ação em lote */}
          <div className="bg-slate-900 text-white rounded-[12px] p-3 flex flex-wrap items-center gap-2 text-sm sticky top-16 z-40 shadow-[var(--shadow-card-hover)]">
            <Badge tom="primario" className="!bg-slate-800 !text-blue-300">
              {sel.size} marcado(s)
            </Badge>
            <button
              onClick={selecionarTodosFiltrados}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-700 text-slate-300
                hover:bg-slate-800 hover:text-white transition-colors duration-150 text-xs"
            >
              <CheckSquare className="w-3.5 h-3.5" aria-hidden />
              marcar todos da lista ({fmtNum(filtrados.length)})
            </button>
            <button
              onClick={() => setSel(new Set())}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-700 text-slate-300
                hover:bg-slate-800 hover:text-white transition-colors duration-150 text-xs"
            >
              <XSquare className="w-3.5 h-3.5" aria-hidden />
              desmarcar tudo
            </button>
            <span className="mx-1 text-slate-600" aria-hidden>|</span>
            <input
              value={destinoBusca}
              onChange={(e) => setDestinoBusca(e.target.value)}
              placeholder="Para onde vão? Digite o setor novo…"
              aria-label="Buscar setor novo de destino"
              className="h-8 rounded-lg border border-slate-700 bg-slate-800 px-3 w-72 text-sm text-white
                placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            {(destinoBusca || sel.size > 0) && (
              <div className="w-full flex flex-wrap gap-1 pt-1">
                {sel.size === 0 && (
                  <span className="text-xs text-slate-400 py-1">
                    primeiro marque os setores antigos na lista abaixo, depois clique no destino:
                  </span>
                )}
                {destinosCandidatos.map((s) => (
                  <button
                    key={s.id}
                    disabled={aplicando || sel.size === 0}
                    onClick={() => aplicarDestino(s.id)}
                    className="h-7 px-2.5 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-40
                      transition-colors duration-150 text-xs font-medium max-w-72 truncate"
                    title={`${s.code} ${s.sigla} — ${s.nome}`}
                  >
                    {s.code} · {s.nome}
                  </button>
                ))}
                {destinosCandidatos.length === 0 && (
                  <span className="text-xs text-slate-400 py-1">
                    nenhum setor novo disponível para receber mapeamentos — crie o setor na aba
                    Árvore primeiro (ele precisa ser folha, sem filhos, com Processo Digital ligado)
                  </span>
                )}
              </div>
            )}
            <span className="mx-1 text-slate-600" aria-hidden>|</span>
            <button
              onClick={() => setModalSemDestino(true)}
              disabled={aplicando || sel.size === 0}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-amber-500/60 text-amber-300
                hover:bg-slate-800 disabled:opacity-40 transition-colors duration-150 text-xs"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden />
              sem destino
            </button>
            <button
              onClick={removerMapeamentos}
              disabled={aplicando || sel.size === 0}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-red-500/60 text-red-300
                hover:bg-slate-800 disabled:opacity-40 transition-colors duration-150 text-xs"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden />
              desfazer mapeamento
            </button>
            {eu?.papel === "admin" && (
              <button
                onClick={() => setModalResponsavel(true)}
                disabled={aplicando || sel.size === 0}
                title="Definir qual secretaria é responsável por triar/mapear os setores marcados"
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-emerald-500/60 text-emerald-300
                  hover:bg-slate-800 disabled:opacity-40 transition-colors duration-150 text-xs"
              >
                definir responsável
              </button>
            )}
          </div>

          {/* Painel dos marcados — mostra exatamente o que será afetado */}
          {sel.size > 0 && (
            <div className="bg-surface rounded-[12px] border border-primary/30 shadow-[var(--shadow-card)] animate-fade-in">
              <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
                <button
                  onClick={() => setPainelSelAberto((v) => !v)}
                  aria-expanded={painelSelAberto}
                  className="flex items-center gap-1.5 text-sm font-medium hover:text-primary transition-colors duration-150"
                >
                  {painelSelAberto ? (
                    <ChevronDown className="w-4 h-4" aria-hidden />
                  ) : (
                    <ChevronRight className="w-4 h-4" aria-hidden />
                  )}
                  {fmtNum(sel.size)} setor(es) marcado(s)
                </button>
                <span className="text-xs text-muted">
                  levam <b className="text-foreground">{fmtNum(totaisSelecionados.proc)}</b> processos ativos
                  {totaisSelecionados.usuarios > 0 && (
                    <> e <b className="text-foreground">{fmtNum(totaisSelecionados.usuarios)}</b> usuários</>
                  )}
                </span>
                <button
                  onClick={() => setSel(new Set())}
                  className="ml-auto text-xs text-muted hover:text-danger transition-colors duration-150"
                >
                  desmarcar tudo
                </button>
              </div>
              {painelSelAberto && (
                <div className="p-2.5 max-h-44 overflow-y-auto flex flex-wrap gap-1.5">
                  {selecionados.slice(0, 300).map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center gap-1 max-w-72 rounded-lg bg-blue-50 text-blue-800
                        border border-blue-100 pl-2 pr-1 py-1 text-xs"
                      title={`${a.name}${a.parent_name ? ` — pai: ${a.parent_name}` : ""}`}
                    >
                      <span className="truncate">{a.name}</span>
                      <span className="text-blue-500 tabular-nums shrink-0">
                        ({fmtNum(a.doing + a.todo + a.stopped)})
                      </span>
                      <button
                        onClick={() => alternarSel(a.id)}
                        aria-label={`Desmarcar ${a.name}`}
                        className="shrink-0 rounded p-0.5 hover:bg-blue-100 hover:text-blue-900 transition-colors duration-150"
                      >
                        <X className="w-3 h-3" aria-hidden />
                      </button>
                    </span>
                  ))}
                  {selecionados.length > 300 && (
                    <span className="text-xs text-muted self-center px-1">
                      … e mais {fmtNum(selecionados.length - 300)} (todos serão afetados)
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tabela */}
          <TableShell
            maxAltura="max-h-[calc(100vh-380px)]"
            head={
              <tr>
                <Th className="w-8"><span className="sr-only">Selecionar</span></Th>
                <Th>Setor antigo</Th>
                <Th>Pai atual</Th>
                <Th className="text-right" title="Pessoas vinculadas ao setor no sistema antigo">Usuários</Th>
                <Th className="text-right" title="Processos em andamento + a fazer + parados">Proc. ativos</Th>
                <Th className="text-right" title="Processos arquivados (ficam no histórico, não migram)">Arquivados</Th>
                <Th title="Órgão novo sugerido automaticamente pela planilha de trabalho">Órgão sug.</Th>
                <Th title="Setores antigos com exatamente o mesmo nome — podem ser resolvidos juntos">Repetidos</Th>
                <Th>Destino</Th>
              </tr>
            }
            vazio={
              filtrados.length === 0 ? (
                <EmptyState
                  icone={SearchX}
                  titulo="Nenhum setor encontrado"
                  descricao="Ajuste os filtros ou o termo de busca para ver resultados."
                />
              ) : undefined
            }
          >
            {filtrados.slice(0, 400).map((a) => {
              const vivo = a.doing + a.todo + a.stopped > 0 || a.usuarios > 0;
              return (
                <tr
                  key={a.id}
                  className={`cursor-pointer ${sel.has(a.id) ? "!bg-blue-50" : ""}`}
                  onClick={() => alternarSel(a.id)}
                >
                  <Td>
                    <input
                      type="checkbox"
                      readOnly
                      checked={sel.has(a.id)}
                      aria-label={`Selecionar ${a.name}`}
                      className="rounded border-border pointer-events-none"
                    />
                  </Td>
                  <Td>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs text-muted flex items-center gap-1.5 flex-wrap">
                      {a.acronym}
                      {a.sob_pai_nao_usar === 1 && <Badge tom="rosa">sob “não usar”</Badge>}
                      {!vivo && <Badge tom="neutro">100% arquivado</Badge>}
                    </div>
                  </Td>
                  <Td className="text-xs text-muted max-w-48 truncate">{a.parent_name}</Td>
                  <Td className="text-right text-xs tabular-nums">{fmtNum(a.usuarios)}</Td>
                  <Td
                    className="text-right text-xs tabular-nums font-medium"
                    title={`Em andamento: ${fmtNum(a.doing)} · A fazer: ${fmtNum(a.todo)} · Parados: ${fmtNum(a.stopped)}`}
                  >
                    {fmtNum(a.doing + a.todo + a.stopped)}
                  </Td>
                  <Td className="text-right text-xs tabular-nums text-muted">{fmtNum(a.archived)}</Td>
                  <Td
                    className="text-xs"
                    title={
                      a.orgao_responsavel
                        ? `Responsável definido pelo admin (órgão ${a.orgao_responsavel})`
                        : a.orgao_sugerido
                          ? `Sugestão automática da planilha (órgão ${a.orgao_sugerido})`
                          : "Sem responsável — triagem manual do admin"
                    }
                  >
                    {a.orgao_efetivo ? (
                      <span className={a.orgao_responsavel ? "font-semibold text-emerald-700" : ""}>
                        {siglaOrgao.get(a.orgao_efetivo) ?? a.orgao_efetivo}
                      </span>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td className="text-xs">
                    {a.cluster_dup && (clusterCount.get(a.cluster_dup) ?? 0) > 1 ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setFCluster(a.cluster_dup!);
                        }}
                        className="text-primary hover:underline whitespace-nowrap"
                        title="Mostrar só os setores com este mesmo nome (dá para resolver todos de uma vez)"
                      >
                        ver {clusterCount.get(a.cluster_dup)} iguais
                      </button>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td className="text-xs">
                    {a.setor_novo_id != null ? (
                      <Badge
                        tom="sucesso"
                        title={`${a.destino_nome ?? ""}${
                          a.mapeado_por ? ` — mapeado por ${a.mapeado_por} em ${fmtDataHora(a.mapeado_em)}` : ""
                        }`}
                      >
                        {a.destino_code} {a.destino_sigla}
                      </Badge>
                    ) : a.sem_destino === 1 ? (
                      <Badge
                        tom="aviso"
                        title={a.mapeado_por ? `por ${a.mapeado_por} em ${fmtDataHora(a.mapeado_em)}` : undefined}
                      >
                        sem destino
                      </Badge>
                    ) : (
                      <span className="text-muted">pendente</span>
                    )}
                  </Td>
                </tr>
              );
            })}
          </TableShell>
          {filtrados.length > 400 && (
            <p className="text-xs text-muted px-1">
              Mostrando 400 de {fmtNum(filtrados.length)} — refine os filtros. (A seleção “todos
              filtrados” inclui a lista completa.)
            </p>
          )}
        </div>
      )}

      {/* Modal definir responsável (admin) */}
      <Modal
        aberto={modalResponsavel}
        onFechar={() => setModalResponsavel(false)}
        titulo={`Definir responsável por ${sel.size} setor(es)`}
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            A secretaria escolhida passa a ver estes setores na visão “Meus órgãos” e fica
            responsável por dar um destino a eles. Ex.: setor tal → responsabilidade da SMA.
          </p>
          <label className="block text-sm">
            <span className="font-medium">Órgão responsável</span>
            <select
              value={orgaoResponsavel}
              onChange={(e) => setOrgaoResponsavel(e.target.value)}
              className="mt-1 w-full h-9 rounded-lg border border-border px-3 text-sm
                transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">— remover atribuição (volta à sugestão automática) —</option>
              {orgaos.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.code} {o.sigla} — {o.nome}
                </option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setModalResponsavel(false)}>
              Cancelar
            </Button>
            <Button loading={aplicando} onClick={confirmarResponsavel}>
              Aplicar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal sem destino (substitui o prompt nativo) */}
      <Modal
        aberto={modalSemDestino}
        onFechar={() => setModalSemDestino(false)}
        titulo={`Marcar ${sel.size} setor(es) sem destino`}
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Setores 100% arquivados podem ficar sem destino. Para setores com processos ou
            usuários ativos, apenas admin com justificativa (Regras 4 e 5).
          </p>
          <label className="block text-sm">
            <span className="font-medium">Justificativa</span>
            <textarea
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              rows={3}
              placeholder="Obrigatória se houver processos/usuários ativos"
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm
                transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setModalSemDestino(false)}>
              Cancelar
            </Button>
            <Button loading={aplicando} onClick={confirmarSemDestino}>
              Marcar sem destino
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
