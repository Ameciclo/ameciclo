import { createFileRoute } from "@tanstack/react-router";
import { useSearch } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";

import Banner from "~/components/Commom/Banner";
import Breadcrumb from "~/components/Commom/Breadcrumb";
import { RouteErrorBoundary, RouteLoading } from "~/components/Commom/RouteBoundaries";
import { EstacionamentoObservatorio } from "~/components/EstacionamentoBicicletas/EstacionamentoObservatorio";
import { Indisponivel } from "~/components/EstacionamentoBicicletas/shared";
import { EstacionamentoSearchSchema, estacionamentoMetaQueryOptions } from "~/queries/dados.estacionamento-bicicletas";
import { seo } from "~/utils/seo";

// /dados/estacionamento-de-bicicletas — o Observatório de Paraciclos e
// Bicicletários. Os filtros e a aba ativa vivem na query string (PRD §2.1/§2.2):
// qualquer seção é endereçável e trocar de aba mantém o contexto.

export const Route = createFileRoute("/dados/estacionamento-de-bicicletas/")({
  validateSearch: EstacionamentoSearchSchema,
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(estacionamentoMetaQueryOptions()),
  head: () =>
    seo({
      title: "Observatório de Paraciclos e Bicicletários - Ameciclo",
      description:
        "Onde estão os estacionamentos de bicicletas mapeados no OpenStreetMap, quantas vagas informam, como se distribuem pelos bairros e o quão perto estão de escolas, equipamentos de saúde e da rede cicloviária.",
      pathname: "/dados/estacionamento-de-bicicletas",
    }),
  component: EstacionamentoDeBicicletas,
  pendingComponent: () => <RouteLoading label="Carregando o observatório..." />,
  pendingMs: 500,
  pendingMinMs: 800,
  errorComponent: RouteErrorBoundary,
});

function EstacionamentoDeBicicletas() {
  const search = useSearch({ from: "/dados/estacionamento-de-bicicletas/" });
  const { data } = useSuspenseQuery(estacionamentoMetaQueryOptions());

  // Sem município importado, a página inteira é honesta sobre isso (PRD §10:
  // estado de ausência, nunca números de reserva).
  if (data.municipalities.length === 0) {
    return (
      <>
        <Banner image="/execucaocicloviaria.png" alt="Capa da plataforma de dados da Ameciclo." />
        <Breadcrumb label="Observatório de Paraciclos e Bicicletários" slug="/dados/estacionamento-de-bicicletas" routes={["/", "/dados"]} />
        <div className="container mx-auto my-10 px-4">
          <Indisponivel
            title="Ainda não há município importado para este observatório."
            text="O retrato vem de uma importação dedicada do OpenStreetMap (job semanal osm-paraciclos). Quando a primeira importação concluir, esta página passa a exibir os dados."
          />
        </div>
      </>
    );
  }

  return (
    <>
      <Banner image="/execucaocicloviaria.png" alt="Capa da plataforma de dados da Ameciclo." />
      <Breadcrumb label="Observatório de Paraciclos e Bicicletários" slug="/dados/estacionamento-de-bicicletas" routes={["/", "/dados"]} />
      <main>
        <EstacionamentoObservatorio municipalities={data.municipalities} neighborhoods={data.neighborhoods} search={search} />
      </main>
    </>
  );
}
