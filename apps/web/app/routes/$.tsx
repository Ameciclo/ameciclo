import { createFileRoute, notFound } from "@tanstack/react-router";

export const Route = createFileRoute("/$")({
  loader: () => {
    // Qualquer rota não mapeada cai aqui: renderiza o componente de 404.
    throw notFound();
  },
});
