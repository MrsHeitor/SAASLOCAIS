"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Modal acessível: fecha com Esc/backdrop, foca o painel ao abrir. */
export default function Modal({
  aberto,
  onFechar,
  titulo,
  children,
  larguraMax = "max-w-md",
}: {
  aberto: boolean;
  onFechar: () => void;
  titulo: ReactNode;
  children: ReactNode;
  larguraMax?: string;
}) {
  const painel = useRef<HTMLDivElement>(null);

  // Mantém a referência mais recente de onFechar sem re-executar os efeitos
  // (onFechar costuma ser uma arrow function nova a cada render do pai; se o
  // efeito de foco depender dela, ele rouba o foco do input a cada tecla).
  const onFecharRef = useRef(onFechar);
  useEffect(() => {
    onFecharRef.current = onFechar;
  }, [onFechar]);

  useEffect(() => {
    if (!aberto) return;
    // foca o primeiro campo do formulário; sem campos, foca o painel
    const primeiroCampo = painel.current?.querySelector<HTMLElement>(
      "input, select, textarea"
    );
    (primeiroCampo ?? painel.current)?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onFecharRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [aberto]);

  if (!aberto) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/50 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={`bg-surface rounded-[12px] shadow-[var(--shadow-modal)] w-full ${larguraMax}
          animate-fade-in-up outline-none max-h-[90vh] flex flex-col`}
      >
        <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0">
          <h2 className="font-semibold text-[15px]">{titulo}</h2>
          <button
            onClick={onFechar}
            aria-label="Fechar"
            className="text-muted hover:text-foreground transition-colors duration-150 rounded"
          >
            <X className="w-4.5 h-4.5" aria-hidden />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
