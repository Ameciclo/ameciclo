import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import Banner from "~/components/Commom/Banner";
import Breadcrumb from "~/components/Commom/Breadcrumb";
import { CardsSession } from "~/components/Dados/CardsSession";
import { ExplanationBoxes } from "~/components/Dados/ExplanationBoxes";
import { ImagesGrid } from "~/components/Dados/ImagesGrid";
import { dadosQueryOptions } from "~/queries/dados";
import { seo } from "~/utils/seo";

export const Route = createFileRoute("/dados/")({
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(dadosQueryOptions()),
  head: () =>
    seo({
      title: "Dados - Ameciclo",
      description:
        "Plataforma de dados da Ameciclo sobre mobilidade ativa, infraestrutura cicloviária, sinistros e orçamento público no Recife.",
      pathname: "/dados",
    }),
  component: Dados,
});

// Cards "comingSoon" permanecem não clicáveis até as páginas existirem.
// Rotas futuras já definidas:
//   Índice de Desenvolvimento Cicloviário -> /dados/ideciclo
//   Paraciclos e Bicicletários            -> /dados/bicicletarios (a definir)
//   Orçamento para a Mobilidade           -> /dados/orcamento-mobilidade (em criação)
//   Memorial de Ciclistas                 -> /dados/memorial (em criação em outra branch)
const FEATURED_PAGES = [
  {
    title: "Nossas Publicações",
    src: "/icons/dados/relatorio.svg",
    url: "/dados/documentos",
    description:
      "Estudos, pesquisas, livros e outras publicações produzidas pela Ameciclo, em parceria ou sobre nossa atuação.",
    target: "",
  },
  {
    title: "Contagens de Ciclistas",
    src: "/icons/dados/contagem.svg",
    url: "/dados/contagens",
    description:
      "Dados sobre o fluxo de bicicletas nas ruas e as características observáveis de quem pedala.",
    target: "",
  },
  {
    title: "Pesquisa Perfil",
    src: "/icons/dados/perfil.svg",
    url: "/dados/perfil",
    description:
      "Conheça quem pedala, suas condições socioeconômicas, hábitos, motivações, dificuldades e percepções sobre a cidade.",
    target: "",
  },
  {
    title: "Índice de Desenvolvimento Cicloviário",
    src: "/icons/dados/ideciclo.svg",
    url: "#",
    description:
      "Avaliação da infraestrutura cicloviária a partir de indicadores de qualidade, conectividade e desenvolvimento da rede.",
    target: "",
    comingSoon: true,
  },
  {
    title: "Execução Cicloviária",
    src: "/icons/dados/cicloviario.svg",
    url: "/dados/execucaocicloviaria",
    description:
      "Acompanhamento da implantação da malha cicloviária e do cumprimento das metas do Plano Diretor Cicloviário.",
    target: "",
  },
  {
    title: "Paraciclos e Bicicletários",
    src: "/icons/dados/bicicletarios.svg",
    url: "#",
    description:
      "Mapeamento e análise da distribuição, disponibilidade e cobertura dos espaços destinados ao estacionamento de bicicletas.",
    target: "",
    comingSoon: true,
  },
  {
    title: "Orçamento para a Mobilidade",
    src: "/icons/dados/orcamento-da-mobilidade.svg",
    url: "#",
    description:
      "Acompanhamento do planejamento e da execução dos recursos públicos destinados à mobilidade ativa e sustentável.",
    target: "",
    comingSoon: true,
  },
  {
    title: "Chamados de Sinistros com Vítima",
    src: "/icons/dados/chamados-de-sinistros.svg",
    url: "/dados/chamados-de-sinistros",
    description:
      "Análise dos atendimentos do SAMU relacionados a sinistros de trânsito, sua distribuição territorial e evolução histórica.",
    target: "",
  },
  {
    title: "Vias Inseguras",
    src: "/icons/dados/vias-inseguras.svg",
    url: "/dados/viasinseguras",
    description:
      "Identificação das vias com maior concentração de sinistros de trânsito, a partir dos registros de atendimento do SAMU.",
    target: "",
  },
  {
    title: "Mortes no Trânsito",
    src: "/icons/dados/sinistros-fatais.svg",
    url: "/dados/sinistros-fatais",
    description:
      "Análise da mortalidade no trânsito, sua evolução histórica, distribuição territorial e perfil das vítimas, com dados do DATASUS.",
    target: "",
  },
  {
    title: "Memorial de Ciclistas Vítimas do Trânsito",
    src: "/icons/dados/memorial.svg",
    url: "#",
    description:
      "Preservação da memória e das histórias das pessoas ciclistas que perderam suas vidas no trânsito, dando visibilidade à violência viária.",
    target: "",
    comingSoon: true,
  },
  {
    title: "Atlas Cicloviário",
    src: "/icons/dados/atlas-cicloviario.svg",
    url: "/dados/ciclodados",
    description:
      "Mapas, dados e indicadores geográficos para conhecer e compreender a mobilidade por bicicleta e a infraestrutura cicloviária.",
    target: "",
    isNew: true,
  },
];

function Dados() {
  const { data: { page } } = useSuspenseQuery(dadosQueryOptions());
  const partnerImages = (page.partners ?? []).flatMap((partner) => {
    const src = partner.image?.[0]?.url;
    if (!src) return [];
    return [
      {
        src,
        alt: partner.title ?? "",
        url: partner.link ?? "#",
      },
    ];
  });

  return (
    <>
      <Banner image={page.cover?.url ?? undefined} alt="Capa da plataforma de dados" />
      <Breadcrumb label="Dados" slug="/dados" routes={["/"]} />
      <ExplanationBoxes
        boxes={[{ title: "O que temos aqui?", description: page.description ?? null }]}
      />
      <CardsSession
        title="Navegue por nossas pesquisas"
        cards={FEATURED_PAGES}
      />
      <ImagesGrid
        title="Outras plataformas de dados de parceiras"
        images={partnerImages}
      />
    </>
  );
}
