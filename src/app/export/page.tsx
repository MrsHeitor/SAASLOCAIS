"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, AlertTriangle, DatabaseBackup } from "lucide-react";
import AppShell from "@/components/AppShell";
import Button from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/cliente";

export default function ExportPage() {
  const toast = useToast();
  const [carregado, setCarregado] = useState(false);
  const [erros, setErros] = useState<number | null>(null);
  const [baixandoBackup, setBaixandoBackup] = useState(false);

  const carregar = useCallback(async () => {
    const v = await api<{ violacoes: Array<{ gravidade: string }> }>("/api/validacao");
    setErros(v.violacoes.filter((x) => x.gravidade === "erro").length);
    setCarregado(true);
  }, []);

  useEffect(() => {
    carregar().catch((e) => toast("erro", e.message));
  }, [carregar, toast]);

  async function baixarArquivo(url: string, nomePadrao: string) {
    const r = await fetch(url);
    if (!r.ok) {
      const j = await r.json().catch(() => null);
      throw new Error(j?.erro ?? `Erro ${r.status}`);
    }
    // usa o nome vindo do servidor quando presente (ex.: backup com data/hora)
    const cd = r.headers.get("Content-Disposition") ?? "";
    const nome = cd.match(/filename="([^"]+)"/)?.[1] ?? nomePadrao;
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    a.click();
    URL.revokeObjectURL(a.href);
    return nome;
  }

  async function baixar(tipo: "organograma" | "depara", forcar = false) {
    try {
      const nome = await baixarArquivo(
        `/api/export?tipo=${tipo}${forcar ? "&forcar=1" : ""}`,
        tipo === "organograma" ? "organograma_novo.csv" : "depara.csv"
      );
      toast("sucesso", `${nome} gerado.`);
    } catch (e) {
      toast("erro", (e as Error).message);
    }
  }

  async function baixarBackup() {
    setBaixandoBackup(true);
    try {
      const nome = await baixarArquivo("/api/backup", "organograma-backup.db");
      toast("sucesso", `Backup ${nome} baixado. Guarde em local seguro.`);
    } catch (e) {
      toast("erro", (e as Error).message);
    } finally {
      setBaixandoBackup(false);
    }
  }

  return (
    <AppShell
      titulo="Export & Administração"
      subtitulo="Artefatos finais para a implantação real e backup do banco"
    >
      {!carregado && <PageSkeleton />}
      {carregado && (
        <div className="space-y-4 animate-fade-in">
          <Card>
            <CardHeader titulo="Exportar artefatos finais (UTF-8)" />
            <div className="p-4 space-y-3">
              {erros !== null && erros > 0 && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-sm flex items-center gap-2.5"
                >
                  <AlertTriangle className="w-4.5 h-4.5 shrink-0" aria-hidden />
                  {erros} erro(s) de validação pendentes — o export normal está bloqueado (Regra 9).
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => baixar("organograma")}>
                  <Download className="w-4 h-4" aria-hidden /> organograma_novo.csv
                </Button>
                <Button onClick={() => baixar("depara")}>
                  <Download className="w-4 h-4" aria-hidden /> depara.csv
                </Button>
                {erros !== null && erros > 0 && (
                  <>
                    <Button variant="warning" onClick={() => baixar("organograma", true)}>
                      forçar organograma
                    </Button>
                    <Button variant="warning" onClick={() => baixar("depara", true)}>
                      forçar depara
                    </Button>
                  </>
                )}
              </div>
              <p className="text-xs text-muted flex items-start gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />
                <span>
                  <code>code;sigla;nome;code_do_pai;orgao_loa;unidade_loa;unidade_sei;habilita_pd</code>
                  {" e "}
                  <code>
                    setor_antigo_id;setor_antigo_nome;setor_novo_code;setor_novo_nome;sem_destino;justificativa
                  </code>
                </span>
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader titulo="Backup do banco" />
            <div className="p-4 space-y-3">
              <p className="text-sm text-muted">
                Baixa uma cópia completa e íntegra do banco (setores novos, mapeamentos, usuários e
                auditoria) em um único arquivo <code>.db</code>. Recomendado: baixe ao fim de cada
                dia de trabalho e guarde em local seguro (ex.: pasta na rede da prefeitura). Para
                restaurar, basta colocar o arquivo de volta em <code>data/organograma.db</code> no
                servidor.
              </p>
              <Button onClick={baixarBackup} loading={baixandoBackup}>
                <DatabaseBackup className="w-4 h-4" aria-hidden /> Baixar backup agora
              </Button>
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
