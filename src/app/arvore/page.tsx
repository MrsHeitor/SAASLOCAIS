"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronRight,
  ChevronDown,
  Plus,
  Pencil,
  Trash2,
  Zap,
  ZapOff,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Card } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { api, fmtNum } from "@/lib/cliente";

type Orgao = { code: string; sigla: string; nome: string; orgao_loa: string | null };
type Setor = {
  id: number;
  code: string;
  sigla: string;
  nome: string;
  parent_code: string;
  nivel: number;
  orgao_code: string;
  orgao_loa: string | null;
  unidade_loa: string | null;
  habilita_pd: number;
  status: string;
  justificativa: string | null;
  n_filhos: number;
  n_mapeamentos: number;
  /** Carga herdada do DE/PARA — apenas dos mapeamentos diretos deste setor. */
  proc_proprios: number;
  usuarios_proprios: number;
  arquivados_proprios: number;
};

/** Carga acumulada de um nó: o que é dele + tudo dos descendentes. */
type Carga = { proc: number; usuarios: number; arquivados: number; mapeamentos: number };
type UnidadeLoa = { orgao_unidade: string; unidade: string; obs: string | null };

type Dados = { orgaos: Orgao[]; setores: Setor[]; unidadesLoa: UnidadeLoa[] };
type Eu = { papel: "admin" | "secretaria"; orgaosAtribuidos: string[] };

type FormState = {
  aberto: boolean;
  parentCode: string;
  editando: Setor | null;
  nome: string;
  sigla: string;
  unidadeLoa: string;
  habilitaPd: boolean;
  justificativa: string;
};

const FORM_VAZIO: FormState = {
  aberto: false,
  parentCode: "",
  editando: null,
  nome: "",
  sigla: "",
  unidadeLoa: "",
  habilitaPd: true,
  justificativa: "",
};

export default function ArvorePage() {
  const toast = useToast();
  const [dados, setDados] = useState<Dados | null>(null);
  const [eu, setEu] = useState<Eu | null>(null);
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<FormState>(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<Setor | null>(null);
  const [excluindoBusy, setExcluindoBusy] = useState(false);

  const carregar = useCallback(async () => {
    const [d, us] = await Promise.all([
      api<Dados>("/api/arvore"),
      api<{ eu: Eu }>("/api/usuarios"),
    ]);
    setDados(d);
    setEu(us.eu);
  }, []);

  // secretaria só pode mexer nos órgãos atribuídos a ela (o backend também valida)
  const podeEditar = useCallback(
    (orgaoCode: string) =>
      eu?.papel === "admin" || (eu?.orgaosAtribuidos ?? []).includes(orgaoCode),
    [eu]
  );

  useEffect(() => {
    carregar().catch((e) => toast("erro", e.message));
  }, [carregar, toast]);

  const filhosPorPai = useMemo(() => {
    const m = new Map<string, Setor[]>();
    for (const s of dados?.setores ?? []) {
      m.set(s.parent_code, [...(m.get(s.parent_code) ?? []), s]);
    }
    return m;
  }, [dados]);

  /**
   * Quanto cada nó recebe do DE/PARA, somando os descendentes.
   * Como só folhas recebem mapeamento, os pais mostram o total do seu ramo —
   * é isso que responde "quantos processos vão ficar neste setor".
   */
  const cargaPorCode = useMemo(() => {
    const porCode = new Map<string, Setor>();
    for (const s of dados?.setores ?? []) porCode.set(s.code, s);

    const cache = new Map<string, Carga>();
    function calcular(code: string): Carga {
      const pronto = cache.get(code);
      if (pronto) return pronto;
      const s = porCode.get(code);
      const acc: Carga = {
        proc: s?.proc_proprios ?? 0,
        usuarios: s?.usuarios_proprios ?? 0,
        arquivados: s?.arquivados_proprios ?? 0,
        mapeamentos: s?.n_mapeamentos ?? 0,
      };
      for (const f of filhosPorPai.get(code) ?? []) {
        const c = calcular(f.code);
        acc.proc += c.proc;
        acc.usuarios += c.usuarios;
        acc.arquivados += c.arquivados;
        acc.mapeamentos += c.mapeamentos;
      }
      cache.set(code, acc);
      return acc;
    }

    for (const o of dados?.orgaos ?? []) calcular(o.code);
    for (const s of dados?.setores ?? []) calcular(s.code);
    return cache;
  }, [dados, filhosPorPai]);

  const CARGA_VAZIA: Carga = { proc: 0, usuarios: 0, arquivados: 0, mapeamentos: 0 };

  /** Badges de carga (processos/usuários) usados tanto em órgão quanto em setor. */
  function BadgesCarga({ code, folha }: { code: string; folha: boolean }) {
    const c = cargaPorCode.get(code) ?? CARGA_VAZIA;
    if (c.mapeamentos === 0) return null;
    const escopo = folha ? "deste setor" : "somando todo o ramo";
    return (
      <>
        <Badge
          tom={c.proc > 0 ? "primario" : "neutro"}
          title={`Processos vivos (em andamento + a fazer + parados) que passam a ficar aqui, ${escopo}.`}
        >
          {fmtNum(c.proc)} processos
        </Badge>
        {c.usuarios > 0 && (
          <Badge tom="neutro" title={`Usuários vinculados aos setores antigos mapeados, ${escopo}.`}>
            {fmtNum(c.usuarios)} usu.
          </Badge>
        )}
      </>
    );
  }

  function alternar(code: string) {
    setAbertos((prev) => {
      const n = new Set(prev);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });
  }

  function abrirCriar(parentCode: string) {
    setForm({ ...FORM_VAZIO, aberto: true, parentCode });
  }

  function abrirEditar(s: Setor) {
    setForm({
      aberto: true,
      parentCode: s.parent_code,
      editando: s,
      nome: s.nome,
      sigla: s.sigla,
      unidadeLoa: s.unidade_loa ?? "",
      habilitaPd: s.habilita_pd === 1,
      justificativa: s.justificativa ?? "",
    });
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const unidadeLoa = form.unidadeLoa || null;
      const orgaoLoa = unidadeLoa ? unidadeLoa.split(".")[0] : null;
      const body = {
        nome: form.nome,
        sigla: form.sigla,
        parentCode: form.parentCode,
        orgaoLoa,
        unidadeLoa,
        habilitaPd: form.habilitaPd,
        justificativa: form.justificativa || null,
      };
      const r = form.editando
        ? await api<{ setor: Setor; avisos: string[] }>(`/api/setores/${form.editando.id}`, {
            method: "PATCH",
            body: JSON.stringify(body),
          })
        : await api<{ setor: Setor; avisos: string[] }>("/api/setores", {
            method: "POST",
            body: JSON.stringify(body),
          });
      await carregar();
      const parentCode = form.parentCode;
      setForm(FORM_VAZIO);
      if (r.avisos?.length) {
        for (const a of r.avisos) toast("aviso", a);
      } else {
        toast("sucesso", form.editando ? "Setor atualizado." : `Setor ${r.setor.code} criado.`);
      }
      setAbertos((prev) => new Set(prev).add(parentCode));
    } catch (err) {
      toast("erro", (err as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarExclusao() {
    if (!excluindo) return;
    setExcluindoBusy(true);
    try {
      await api(`/api/setores/${excluindo.id}`, { method: "DELETE" });
      await carregar();
      toast("sucesso", `Setor ${excluindo.code} excluído.`);
      setExcluindo(null);
    } catch (err) {
      toast("erro", (err as Error).message);
    } finally {
      setExcluindoBusy(false);
    }
  }

  async function alternarPd(s: Setor) {
    try {
      const r = await api<{ setor: Setor; avisos: string[] }>(`/api/setores/${s.id}`, {
        method: "PATCH",
        body: JSON.stringify({ habilitaPd: s.habilita_pd !== 1 }),
      });
      await carregar();
      if (r.avisos?.length) for (const a of r.avisos) toast("aviso", a);
      else toast("sucesso", `Processo Digital ${s.habilita_pd === 1 ? "desabilitado" : "habilitado"} em ${s.code}.`);
    } catch (err) {
      toast("erro", (err as Error).message);
    }
  }

  const acoesLinha = (s: Setor) =>
    !podeEditar(s.orgao_code) ? null : (
    <span className="hidden group-hover:inline-flex items-center gap-0.5 ml-1">
      {s.nivel < 4 && (
        <button
          onClick={() => abrirCriar(s.code)}
          title="Criar filho"
          aria-label={`Criar filho de ${s.code}`}
          className="p-1 rounded text-muted hover:text-primary hover:bg-blue-50 transition-colors duration-150"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden />
        </button>
      )}
      <button
        onClick={() => abrirEditar(s)}
        title="Editar"
        aria-label={`Editar ${s.code}`}
        className="p-1 rounded text-muted hover:text-foreground hover:bg-slate-100 transition-colors duration-150"
      >
        <Pencil className="w-3.5 h-3.5" aria-hidden />
      </button>
      <button
        onClick={() => alternarPd(s)}
        title={s.habilita_pd === 1 ? "Desabilitar Processo Digital" : "Habilitar Processo Digital"}
        aria-label={`Alternar PD de ${s.code}`}
        className="p-1 rounded text-muted hover:text-indigo-600 hover:bg-indigo-50 transition-colors duration-150"
      >
        {s.habilita_pd === 1 ? (
          <ZapOff className="w-3.5 h-3.5" aria-hidden />
        ) : (
          <Zap className="w-3.5 h-3.5" aria-hidden />
        )}
      </button>
      <button
        onClick={() => setExcluindo(s)}
        title="Excluir"
        aria-label={`Excluir ${s.code}`}
        className="p-1 rounded text-muted hover:text-danger hover:bg-red-50 transition-colors duration-150"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden />
      </button>
    </span>
    );

  function No({ setor }: { setor: Setor }) {
    const filhos = filhosPorPai.get(setor.code) ?? [];
    const folha = filhos.length === 0;
    const aberto = abertos.has(setor.code);
    return (
      <div className="ml-5 border-l border-border pl-3">
        <div className="flex items-center gap-2 py-1 group rounded-lg -ml-1 pl-1 hover:bg-slate-50 transition-colors duration-150">
          <button
            onClick={() => alternar(setor.code)}
            aria-label={aberto ? `Recolher ${setor.code}` : `Expandir ${setor.code}`}
            className={`w-5 text-muted ${filhos.length === 0 ? "invisible" : ""}`}
          >
            {aberto ? (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden />
            )}
          </button>
          <span className="font-mono text-xs text-muted">{setor.code}</span>
          <span className="font-medium text-sm">{setor.nome}</span>
          <span className="text-xs text-muted">({setor.sigla})</span>
          {folha ? (
            <Badge tom="sucesso">folha</Badge>
          ) : (
            <Badge tom="neutro">{filhos.length} filho(s)</Badge>
          )}
          {setor.habilita_pd === 1 && <Badge tom="primario">PD</Badge>}
          {setor.n_mapeamentos > 0 && <Badge tom="aviso">{setor.n_mapeamentos} DE/PARA</Badge>}
          <BadgesCarga code={setor.code} folha={folha} />
          {setor.unidade_loa && <Badge tom="roxo">LOA {setor.unidade_loa}</Badge>}
          {acoesLinha(setor)}
        </div>
        {aberto && filhos.map((f) => <No key={f.id} setor={f} />)}
      </div>
    );
  }

  return (
    <AppShell
      titulo="Árvore"
      subtitulo={
        dados
          ? `${dados.setores.length} setor(es) novos — meta 100–200`
          : "Estrutura hierárquica do novo organograma"
      }
    >
      {!dados && <PageSkeleton />}
      {dados && (
        <Card className="p-4 animate-fade-in">
          {dados.orgaos.map((o) => {
            const filhos = filhosPorPai.get(o.code) ?? [];
            const aberto = abertos.has(o.code);
            return (
              <div key={o.code} className="py-0.5">
                <div className="flex items-center gap-2 group rounded-lg pl-1 hover:bg-slate-50 transition-colors duration-150">
                  <button
                    onClick={() => alternar(o.code)}
                    aria-label={aberto ? `Recolher ${o.nome}` : `Expandir ${o.nome}`}
                    className={`w-5 text-muted ${filhos.length === 0 ? "invisible" : ""}`}
                  >
                    {aberto ? (
                      <ChevronDown className="w-4 h-4" aria-hidden />
                    ) : (
                      <ChevronRight className="w-4 h-4" aria-hidden />
                    )}
                  </button>
                  <span className="font-mono text-xs text-muted">{o.code}</span>
                  <span className="font-semibold text-sm">{o.nome}</span>
                  <span className="text-xs text-muted">({o.sigla})</span>
                  {["30", "90"].includes(o.code) && <Badge tom="rosa">rubrica orçamentária</Badge>}
                  <span className="text-xs text-muted">{filhos.length} filho(s)</span>
                  <BadgesCarga code={o.code} folha={false} />
                  {podeEditar(o.code) && (
                    <button
                      onClick={() => abrirCriar(o.code)}
                      title="Criar filho"
                      aria-label={`Criar setor sob ${o.sigla}`}
                      className="hidden group-hover:inline-flex p-1 rounded text-muted hover:text-primary hover:bg-blue-50 transition-colors duration-150"
                    >
                      <Plus className="w-4 h-4" aria-hidden />
                    </button>
                  )}
                </div>
                {aberto && filhos.map((f) => <No key={f.id} setor={f} />)}
              </div>
            );
          })}
        </Card>
      )}

      <Modal
        aberto={form.aberto}
        onFechar={() => setForm(FORM_VAZIO)}
        titulo={form.editando ? `Editar ${form.editando.code}` : `Novo setor sob ${form.parentCode}`}
      >
        <form onSubmit={salvar} className="space-y-3">
          <label className="block text-sm">
            <span className="font-medium">Nome*</span>
            <input
              required
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              className="mt-1 w-full h-9 rounded-lg border border-border px-3 text-sm uppercase
                transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="DEPARTAMENTO DE COMPRAS"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Sigla* (única no organograma)</span>
            <input
              required
              value={form.sigla}
              onChange={(e) => setForm({ ...form, sigla: e.target.value })}
              className="mt-1 w-full h-9 rounded-lg border border-border px-3 text-sm uppercase
                transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              placeholder="DCOMP"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Unidade LOA (onde secretário assina)</span>
            <select
              value={form.unidadeLoa}
              onChange={(e) => setForm({ ...form, unidadeLoa: e.target.value })}
              className="mt-1 w-full h-9 rounded-lg border border-border px-3 text-sm
                transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">— nenhuma —</option>
              {(dados?.unidadesLoa ?? []).map((u) => (
                <option key={u.orgao_unidade} value={u.orgao_unidade}>
                  {u.orgao_unidade} — {u.unidade}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.habilitaPd}
              onChange={(e) => setForm({ ...form, habilitaPd: e.target.checked })}
              className="rounded border-border"
            />
            Habilitar Processo Digital (apenas folhas)
          </label>
          <label className="block text-sm">
            <span className="font-medium">Justificativa (se não receber DE/PARA)</span>
            <textarea
              value={form.justificativa}
              onChange={(e) => setForm({ ...form, justificativa: e.target.value })}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm
                transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              rows={2}
            />
          </label>
          <div className="flex gap-2 justify-end pt-2">
            <Button type="button" variant="secondary" onClick={() => setForm(FORM_VAZIO)}>
              Cancelar
            </Button>
            <Button type="submit" loading={salvando}>
              Salvar
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        aberto={excluindo !== null}
        titulo="Excluir setor"
        mensagem={
          excluindo ? (
            <>
              Excluir <b>{excluindo.code} — {excluindo.nome}</b>? Esta ação não pode ser desfeita.
            </>
          ) : null
        }
        rotuloConfirmar="Excluir"
        perigoso
        carregando={excluindoBusy}
        onConfirmar={confirmarExclusao}
        onCancelar={() => setExcluindo(null)}
      />
    </AppShell>
  );
}
