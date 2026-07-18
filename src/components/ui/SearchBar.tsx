"use client";

import { Search, X } from "lucide-react";

export default function SearchBar({
  valor,
  onMudar,
  placeholder = "Buscar…",
  className = "",
  autoFocus,
}: {
  valor: string;
  onMudar: (v: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search
        className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden
      />
      <input
        type="search"
        value={valor}
        autoFocus={autoFocus}
        onChange={(e) => onMudar(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full h-9 rounded-lg border border-border bg-surface pl-9 pr-8 text-sm
          placeholder:text-muted transition-colors duration-150
          focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20
          [&::-webkit-search-cancel-button]:hidden"
      />
      {valor && (
        <button
          onClick={() => onMudar("")}
          aria-label="Limpar busca"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
        >
          <X className="w-3.5 h-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}
