import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dados/dom/")({
  beforeLoad: () => {
    throw redirect({ href: "/dados/orcamento-mobilidade?ente=recife", statusCode: 301 });
  },
});
