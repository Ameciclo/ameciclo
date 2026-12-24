import { createFileRoute, redirect } from "@tanstack/react-router";

// O endereço antigo (/dados/ciclodados) continua valendo: redireciona para o oficial (/dados/atlas)
// preservando a query string (lat/lon/zoom, camadas, visão etc.) e o hash.
export const Route = createFileRoute("/dados/ciclodados/")({
  beforeLoad: ({ location }) => {
    throw redirect({
      href: `/dados/atlas${location.searchStr}${location.hash ? `#${location.hash}` : ""}`,
      statusCode: 301,
    });
  },
});
