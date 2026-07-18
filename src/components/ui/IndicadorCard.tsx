"use client";

import type { LucideIcon } from "lucide-react";
import { Card } from "./Card";

type Tom = "neutro" | "primario" | "sucesso" | "aviso" | "erro";

const TONS: Record<Tom, { icone: string; valor: string }> = {
  neutro: { icone: "bg-slate-100 text-slate-600", valor: "text-foreground" },
  primario: { icone: "bg-blue-50 text-primary", valor: "text-primary" },
  sucesso: { icone: "bg-green-50 text-success", valor: "text-green-600" },
  aviso: { icone: "bg-amber-50 text-warning", valor: "text-amber-600" },
  erro: { icone: "bg-red-50 text-danger", valor: "text-red-600" },
};

/** Card de indicador do dashboard: ícone, título, valor, complemento, cor contextual. */
export default function IndicadorCard({
  icone: Icone,
  titulo,
  valor,
  sub,
  tom = "neutro",
  onClick,
}: {
  icone: LucideIcon;
  titulo: string;
  valor: string;
  sub?: string;
  tom?: Tom;
  onClick?: () => void;
}) {
  const t = TONS[tom];
  const conteudo = (
    <div className="p-4 flex items-start gap-3.5">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${t.icone}`}>
        <Icone className="w-5 h-5" aria-hidden />
      </div>
      <div className="min-w-0">
        <div className="text-[13px] text-muted truncate">{titulo}</div>
        <div className={`text-2xl font-bold leading-tight tracking-tight ${t.valor}`}>{valor}</div>
        {sub && <div className="text-xs text-muted mt-0.5">{sub}</div>}
      </div>
    </div>
  );
  if (onClick) {
    return (
      <Card hover className="text-left w-full p-0">
        <button onClick={onClick} className="w-full text-left cursor-pointer rounded-[12px]">
          {conteudo}
        </button>
      </Card>
    );
  }
  return <Card hover>{conteudo}</Card>;
}
