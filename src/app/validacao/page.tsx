"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import { api, fmtNum } from "@/lib/cliente";

type Violacao = {
  regra: number;
  gravidade: "erro" | "aviso";
  contexto: string;
  mensagem: string;
  orgao: string | null;
};

type Orgao = { code: string; sigla: string; nome: string };
type Eu = { papel: "admin" | "secretaria"; orgaosAtribuidos: string[] };

const NOMES_REGRAS: Record<number, string> = {
  1: "Máscara de código 00.00.00.00",
  2: "Sigla única",
  3: "Processo Digital só em folhas",
  4: "Setor vivo precisa de destino folha+PD",
  5: "Arquivados podem ficar sem destino",
  6: "Rubricas orçamentárias (30/90)",
  7: "Setor novo sem mapeamento precisa de justificativa",
  8: "Dimensionamento (máx. 200)",
};

const PAGINA = 100;

export default function ValidacaoPage() {
  const [violacoes, setViolacoes] = useState<Violacao[] | null>(null);
  const [orgaos, setOrgaos] = useState<Orgao[]>([]);
  const [eu, setEu] = useState<Eu | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [fRegra, setFRegra] = useState<number | 0>(0);
  const [fOrgao, setFOrgao] = useState("");
  const [visiveis, setVisiveis] = useState(PAGINA);

  useEffect(() => {
    Promise.all([
      api<{ violacoes: Violacao[] }>("/api/validacao"),
      api<{ orgaos: Orgao[] }>("/api/arvore"),
      api<{ eu: Eu }>("/api/usuarios"),
    ])
      .then(([v, arv, us]) => {
        setViolacoes(v.violacoes);
        setOrgaos(arv.orgaos);
        setEu(us.eu);
        if (us.eu.papel === "secretaria" && (us.eu.orgaosAtribuidos?.length ?? 0) > 0) {
          setFOrgao("__meus__");
        }
      })
      .catch((e) => setErro(e.message));
  }, []);

  const siglaOrgao = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of orgaos) m.set(o.code, o.sigla);
    return m;
  }, [orgaos]);

  // contagens por órgão (para as opções do filtro)
  const porOrgao = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of violacoes ?? []) {
      const k = v.orgao ?? "__sem__";
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [violacoes]);

  const lista = useMemo(() => {
    const meus = new Set(eu?.orgaosAtribuidos ?? []);
    return (violacoes ?? []).filter((v) => {
      if (fRegra !== 0 && v.regra !== fRegra) return false;
      if (fOrgao === "__meus__") return v.orgao != null && meus.has(v.orgao);
      if (fOrgao === "__sem__") return v.orgao == null;
      if (fOrgao) return v.orgao === fOrgao;
      return true;
    });
  }, [violacoes, fRegra, fOrgao, eu]);

  const porRegra = useMemo(() => {
    const m = new Map<number, number>();
    for (const v of violacoes ?? []) m.set(v.regra, (m.get(v.regra) ?? 0) + 1);
    return m;
  }, [violacoes]);

  function mudarRegra(r: number | 0) {
    setFRegra(r);
    setVisiveis(PAGINA);
  }
  function mudarOrgao(o: string) {
    setFOrgao(o);
    setVisiveis(PAGINA);
  }

  return (
    <AppShell
      titulo="Validação"
      subtitulo="Relatório de violações das regras 1–8 — precisa estar limpo antes do export"
    >
      {erro && (
        <Card className="p-4 text-sm text-danger" role="alert">
          {erro}
        </Card>
      )}
      {violacoes === null && !erro && <PageSkeleton />}
      {violacoes !== null && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex flex-wrap gap-2 items-center" role="group" aria-label="Filtros">
            <select
              value={fOrgao}
              onChange={(e) => mudarOrgao(e.target.value)}
              aria-label="Filtrar por órgão"
              className="h-8 rounded-lg border border-border bg-surface px-2.5 text-[13px]
                transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Órgão: todos ({fmtNum(violacoes.length)})</option>
              {eu?.papel === "secretaria" && (eu.orgaosAtribuidos?.length ?? 0) > 0 && (
                <option value="__meus__">Meus órgãos</option>
              )}
              {[...porOrgao.entries()]
                .filter(([k]) => k !== "__sem__")
                .sort((a, b) => b[1] - a[1])
                .map(([code, n]) => (
                  <option key={code} value={code}>
                    {siglaOrgao.get(code) ?? code} ({fmtNum(n)})
                  </option>
                ))}
              {porOrgao.has("__sem__") && (
                <option value="__sem__">— sem órgão — ({fmtNum(porOrgao.get("__sem__")!)})</option>
              )}
            </select>
            <button
              onClick={() => mudarRegra(0)}
              aria-pressed={fRegra === 0}
              className={`h-8 px-3 rounded-lg text-[13px] font-medium border transition-colors duration-150 ${
                fRegra === 0
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-surface border-border text-muted hover:text-foreground hover:bg-slate-50"
              }`}
            >
              Todas ({fmtNum(violacoes.length)})
            </button>
            {[...porRegra.entries()]
              .sort((a, b) => a[0] - b[0])
              .map(([r, n]) => (
                <button
                  key={r}
                  onClick={() => mudarRegra(r)}
                  aria-pressed={fRegra === r}
                  title={NOMES_REGRAS[r]}
                  className={`h-8 px-3 rounded-lg text-[13px] font-medium border transition-colors duration-150 ${
                    fRegra === r
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-surface border-border text-muted hover:text-foreground hover:bg-slate-50"
                  }`}
                >
                  Regra {r} ({fmtNum(n)})
                </button>
              ))}
          </div>

          {violacoes.length === 0 ? (
            <Card>
              <EmptyState
                icone={CheckCircle2}
                titulo="Nenhuma violação encontrada"
                descricao="Todas as regras estão sendo respeitadas. Pronto para exportar."
              />
            </Card>
          ) : lista.length === 0 ? (
            <Card>
              <EmptyState
                icone={CheckCircle2}
                titulo="Nada pendente neste filtro"
                descricao="Não há violações para o órgão/regra selecionados."
              />
            </Card>
          ) : (
            <>
              <p className="text-sm text-muted px-1">
                {fmtNum(lista.length)} pendência(s) no filtro atual
                {lista.length > visiveis && ` — mostrando as primeiras ${fmtNum(visiveis)}`}
              </p>
              <Card className="divide-y divide-slate-100">
                {lista.slice(0, visiveis).map((v, i) => (
                  <div key={i} className="px-4 py-3 flex items-start gap-3 text-sm">
                    <Badge tom={v.gravidade === "erro" ? "erro" : "aviso"} className="mt-0.5 shrink-0">
                      {v.gravidade === "erro" ? "ERRO" : "AVISO"} · R{v.regra}
                    </Badge>
                    {v.orgao && (
                      <Badge tom="neutro" className="mt-0.5 shrink-0">
                        {siglaOrgao.get(v.orgao) ?? v.orgao}
                      </Badge>
                    )}
                    <div className="min-w-0">
                      <span className="text-muted text-xs">{v.contexto} — </span>
                      {v.mensagem}
                    </div>
                  </div>
                ))}
              </Card>
              {lista.length > visiveis && (
                <div className="flex justify-center">
                  <Button variant="secondary" onClick={() => setVisiveis((n) => n + PAGINA)}>
                    Mostrar mais {fmtNum(Math.min(PAGINA, lista.length - visiveis))} de{" "}
                    {fmtNum(lista.length - visiveis)} restantes
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
