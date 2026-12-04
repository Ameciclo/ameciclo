import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dados/loa/")({
  beforeLoad: () => {
    throw redirect({ href: "/dados/orcamento-mobilidade?ente=pe", statusCode: 301 });
  },
});
