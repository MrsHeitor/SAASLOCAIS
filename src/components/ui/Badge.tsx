"use client";

import type { ReactNode } from "react";

type Tom = "neutro" | "primario" | "sucesso" | "aviso" | "erro" | "roxo" | "rosa";

const TONS: Record<Tom, string> = {
  neutro: "bg-slate-100 text-slate-600",
  primario: "bg-blue-50 text-blue-700",
  sucesso: "bg-green-50 text-green-700",
  aviso: "bg-amber-50 text-amber-700",
  erro: "bg-red-50 text-red-700",
  roxo: "bg-purple-50 text-purple-700",
  rosa: "bg-rose-50 text-rose-700",
};

export default function Badge({
  tom = "neutro",
  children,
  title,
  className = "",
}: {
  tom?: Tom;
  children: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${TONS[tom]} ${className}`}
    >
      {children}
    </span>
  );
}
