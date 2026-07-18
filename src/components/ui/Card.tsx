"use client";

import type { HTMLAttributes, ReactNode } from "react";

/** Superfície padrão: fundo branco, radius 12, sombra discreta. */
export function Card({
  className = "",
  hover = false,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { hover?: boolean; children: ReactNode }) {
  return (
    <div
      className={`bg-surface rounded-[12px] border border-border shadow-[var(--shadow-card)]
        ${hover ? "transition-shadow duration-200 hover:shadow-[var(--shadow-card-hover)]" : ""}
        ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  titulo,
  acao,
  className = "",
}: {
  titulo: ReactNode;
  acao?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`px-4 py-3 border-b border-border flex items-center justify-between gap-3 ${className}`}>
      <h2 className="font-semibold text-sm text-foreground">{titulo}</h2>
      {acao}
    </div>
  );
}
