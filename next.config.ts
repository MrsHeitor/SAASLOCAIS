import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // o indicador de dev (bolinha "N") fica por padrão no canto inferior esquerdo,
  // em cima do avatar do usuário na sidebar — movido para a direita
  devIndicators: {
    position: "bottom-right",
  },
};

export default nextConfig;
