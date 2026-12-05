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
      "Nossos estudos, pesquisas e livros que participamos ou que fizeramos sobre nós.",
    target: "",
  },
  {
    title: "Contagens de Ciclistas",
    src: "/icons/dados/contagem.svg",
    url: "/dados/contagens",
    description:
      "Contagens das viagens de bicicleta e suas caracteristicas observáveis",
    target: "",
  },
  {
    title: "Pesquisa Perfil",
    src: "/icons/dados/perfil.svg",
    url: "/dados/perfil",
    description: "Dados socio-economicos dos ciclistas e suas percepções",
    target: "",
  },
  {
    title: "Índice de Desenvolvimento Cicloviário",
    src: "/icons/dados/ideciclo.svg",
    url: "#",
    description: "Índice que mede a malha e qualidade da estrutura cicloviaria",
    target: "",
    comingSoon: true,
  },
  {
    title: "Execução Cicloviária",
    src: "/icons/dados/cicloviario.svg",
    url: "/dados/execucaocicloviaria",
    description:
      "Monitoramento das estruturas cicloviárias projetadas e executadas conforme PDC.",
    target: "",
  },
  {
    title: "Paraciclos e Bicicletários",
    src: "/icons/dados/bicicletarios.svg",
    url: "#",
    description:
      "Mapeamento dos paraciclos e bicicletários disponíveis na cidade.",
    target: "",
    comingSoon: true,
  },
  {
    title: "Orçamento para a Mobilidade",
    src: "/icons/dados/orcamento-da-mobilidade.svg",
    url: "#",
    description:
      "Monitoramento do orçamento público conforme sua contribuição para a mobilidade ativa.",
    target: "",
    comingSoon: true,
  },
  {
    title: "Chamados de Sinistros com Vítima",
    src: "/icons/dados/chamados-de-sinistros.svg",
    url: "/dados/chamados-de-sinistros",
    description:
      "Detalhamento dos dados de chamados de sinistros pela SAMU.",
    target: "",
  },
  {
    title: "Vias Inseguras",
    src: "/icons/dados/vias-inseguras.svg",
    url: "/dados/viasinseguras",
    description:
      "Ranking das vias com maior concentração de sinistros de trânsito no Recife baseado nos dados do SAMU.",
    target: "",
  },
  {
    title: "Mortes no Trânsito",
    src: "/icons/dados/sinistros-fatais.svg",
    url: "/dados/sinistros-fatais",
    description:
      "Dados de mortalidade no trânsito extraídos do DATASUS para análise de segurança viária.",
    target: "",
  },
  {
    title: "Memorial de Ciclistas Vítimas do Trânsito",
    src: "/icons/dados/memorial.svg",
    url: "#",
    description:
      "Espaço de memória e homenagem às pessoas ciclistas vítimas do trânsito.",
    target: "",
    comingSoon: true,
  },
  {
    title: "Atlas Cicloviário",
    src: "/icons/dados/atlas-cicloviario.svg",
    url: "/dados/ciclodados",
    description:
      "Plataforma integrada de dados sobre mobilidade urbana e infraestrutura cicloviária",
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
