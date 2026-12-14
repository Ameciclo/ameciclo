import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import Banner from "~/components/Commom/Banner";
import Breadcrumb from "~/components/Commom/Breadcrumb";
import MemorialClientSide from "~/components/Memorial/MemorialClientSide";
import { RouteLoading, RouteErrorBoundary } from "~/components/Commom/RouteBoundaries";
import { memorialQueryOptions } from "~/queries/dados.memorial";
import { seo } from "~/utils/seo";

export const Route = createFileRoute("/dados/memorial/")({
  validateSearch: (search: Record<string, unknown>): { vitima?: string } => ({
    vitima: typeof search.vitima === "string" ? search.vitima : undefined,
  }),
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(memorialQueryOptions()),
  head: () =>
    seo({
      title: "Memorial de Ciclistas Vítimas de Trânsito - Ameciclo",
      description:
        "Homenagem às pessoas ciclistas vítimas fatais do trânsito em Pernambuco: histórias, locais e bicicletas brancas registrados pela pesquisa histórica da Ameciclo.",
      pathname: "/dados/memorial",
    }),
  component: MemorialPage,
  pendingComponent: () => <RouteLoading label="Carregando memorial..." />,
  pendingMs: 500,
  pendingMinMs: 800,
  errorComponent: RouteErrorBoundary,
});

function MemorialPage() {
  const { data } = useSuspenseQuery(memorialQueryOptions());

  return (
    <>
      <Banner
        title="Memorial de Ciclistas Vítimas de Trânsito"
        image="/pages_covers/sinistros-fatais.png"
        alt="Capa do Memorial de Ciclistas Vítimas de Trânsito"
      />
      <Breadcrumb
        label="Memorial de Ciclistas Vítimas de Trânsito"
        slug="/dados/memorial"
        routes={["/", "/dados"]}
      />
      <MemorialClientSide dados={data} />
    </>
  );
}
