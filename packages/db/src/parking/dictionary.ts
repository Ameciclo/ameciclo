// Dicionários do Observatório de Paraciclos e Bicicletários: valores OSM traduzidos,
// categorias de destino, classes de rua e regras da infraestrutura cicloviária.
//
// Tudo aqui é configuração versionada (METHODOLOGY_VERSION): as regras analíticas
// do PRD que dependem de listas explícitas moram nestas constantes, e a versão
// acompanha cada importação (parking_sync_run) e cada resposta da API.
//
// Fonte das tipologias e categorias: documentação do OpenStreetMap citada no PRD
// (Key:bicycle_parking, Key:access, amenity=* etc.). Valores desconhecidos não são
// descartados: aparecem com o valor bruto, como o PRD exige.

export const METHODOLOGY_VERSION = "1.0";

// ---------------------------------------------------------------------------
// Tipos de estacionamento (Key:bicycle_parking). Rótulo em português; o valor
// bruto sempre é preservado e um valor fora do dicionário aparece como veio do OSM.
// ---------------------------------------------------------------------------
export const PARKING_TYPE_LABELS: Record<string, string> = {
  stands: "Suportes em U (stands)",
  wide_stands: "Suportes em U largos",
  wall_loops: "Argolas de parede",
  rack: "Racks",
  wave: "Ondulado (wave)",
  bollard: "Bolardos",
  shed: "Abrigo (shed)",
  building: "Edifício",
  lockers: "Armários (lockers)",
  "two-tier": "Dois níveis (two-tier)",
  floor: "No piso",
  handlebar_holder: "Suporte de guidão",
  safe_loops: "Argolas protegidas",
  crossbar: "Barra transversal",
};

export function parkingTypeLabel(value: string | null | undefined): string {
  if (!value) return "Não informado";
  return PARKING_TYPE_LABELS[value] ?? value;
}

// ---------------------------------------------------------------------------
// Classificação de acesso (PRD §4.3). Cinco classes; o valor original fica em
// `access` e as condicionais relevantes são preservadas.
// ---------------------------------------------------------------------------
export const ACCESS_CLASSES = ["livre", "condicionado", "restrito", "nao_informado", "outro"] as const;
export type AccessClass = (typeof ACCESS_CLASSES)[number];

export const ACCESS_CLASS_LABELS: Record<AccessClass, string> = {
  livre: "Livre acesso explícito",
  condicionado: "Condicionado",
  restrito: "Restrito",
  nao_informado: "Não informado",
  outro: "Outros/indeterminado",
};

// ---------------------------------------------------------------------------
// Raios de análise (PRD §6.9). Parâmetros operacionais da interface, não normas.
// ---------------------------------------------------------------------------
export const RADII_M = [25, 50, 100, 150, 200, 300, 500, 1000] as const;
export const DESTINATION_RADII_M = [25, 50, 100, 200, 500] as const;
export const CYCLING_RADII_M = [25, 50, 100, 200] as const;
export const DEFAULT_RADIUS = {
  destination: 50,
  coverage: 100,
  cycling: 50,
  alternatives: 100,
} as const;

// Faixa externa de extração: garante candidatura completa para raios de até 1.000 m.
export const EXTRACTION_BUFFER_M = 1000;

// ---------------------------------------------------------------------------
// Malha de ruas (PRD §6.5): recorte analítico dos eixos OSM aceitos.
// service entra, menos parking_aisle/driveway e acessos privados/proibidos.
// ---------------------------------------------------------------------------
export const STREET_CLASSES = [
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
  "tertiary",
  "tertiary_link",
  "unclassified",
  "residential",
  "living_street",
  "pedestrian",
  "service",
] as const;

export const STREET_CLASS_LABELS: Record<string, string> = {
  primary: "Via primária",
  primary_link: "Ramal de via primária",
  secondary: "Via secundária",
  secondary_link: "Ramal de via secundária",
  tertiary: "Via coletora",
  tertiary_link: "Ramal de via coletora",
  unclassified: "Via local não classificada",
  residential: "Via residencial",
  living_street: "Rua de convivência",
  pedestrian: "Via pedestre",
  service: "Via de serviço",
};

// Valores de service que ficam fora da malha analítica.
export const STREET_SERVICE_EXCLUDED = ["parking_aisle", "driveway"] as const;
// Acessos explícitos que excluem um eixo da malha analítica.
export const STREET_ACCESS_EXCLUDED = ["no", "private"] as const;

// ---------------------------------------------------------------------------
// Destinos urbanos (PRD §5.1). Um destino pode pertencer a mais de uma categoria
// (supermercado também é comércio); os denominadores são sempre por categoria e
// nunca somados entre si.
// ---------------------------------------------------------------------------
export type DestinationCategoryKey =
  | "escolas"
  | "creches"
  | "ensino_superior"
  | "hospitais"
  | "clinicas"
  | "farmacias"
  | "mercados"
  | "supermercados"
  | "comercio"
  | "bancos"
  | "governo"
  | "pracas"
  | "parques"
  | "metro_trem"
  | "terminais_onibus"
  | "estacoes"
  | "bibliotecas"
  | "museus"
  | "esportes";

export const DESTINATION_CATEGORIES: { key: DestinationCategoryKey; label: string }[] = [
  { key: "escolas", label: "Escolas" },
  { key: "creches", label: "Creches e pré-escolas" },
  { key: "ensino_superior", label: "Ensino superior" },
  { key: "hospitais", label: "Hospitais" },
  { key: "clinicas", label: "Clínicas e unidades de saúde" },
  { key: "farmacias", label: "Farmácias" },
  { key: "mercados", label: "Mercados e feiras" },
  { key: "supermercados", label: "Supermercados" },
  { key: "comercio", label: "Comércio em geral" },
  { key: "bancos", label: "Bancos" },
  { key: "governo", label: "Órgãos de governo" },
  { key: "pracas", label: "Praças" },
  { key: "parques", label: "Parques" },
  { key: "metro_trem", label: "Estações de metrô e trem" },
  { key: "terminais_onibus", label: "Terminais de ônibus" },
  { key: "estacoes", label: "Outras estações e terminais" },
  { key: "bibliotecas", label: "Bibliotecas" },
  { key: "museus", label: "Museus" },
  { key: "esportes", label: "Equipamentos esportivos" },
];

export const DESTINATION_CATEGORY_LABELS: Record<DestinationCategoryKey, string> = Object.fromEntries(
  DESTINATION_CATEGORIES.map((c) => [c.key, c.label]),
) as Record<DestinationCategoryKey, string>;

// ---------------------------------------------------------------------------
// Infraestrutura cicloviária (PRD §6.7): ciclovias, ciclofaixas e o que não é
// nenhuma das duas. A classificação é descritiva, feita das tags do OSM.
// ---------------------------------------------------------------------------
export type CyclingClass = "ciclovia" | "ciclofaixa" | "outras" | null;

export const CYCLING_CLASS_LABELS: Record<Exclude<CyclingClass, null>, string> = {
  ciclovia: "Ciclovia",
  ciclofaixa: "Ciclofaixa",
  outras: "Outras estruturas (não segregadas)",
};

// ---------------------------------------------------------------------------
// Cenários de oferta (PRD §6): o universo de candidatos nas análises de
// proximidade/cobertura. `qualquer` exclui capacidade zero e access=no, mantém
// desconhecidos; `livre` exige acesso livre explícito sem restrição condicional.
// ---------------------------------------------------------------------------
export const OFFER_SCENARIOS = ["qualquer", "livre"] as const;
export type OfferScenario = (typeof OFFER_SCENARIOS)[number];

// Faixas de capacidade para o filtro e a distribuição (PRD §6.1). "nao_informada"
// é a ausência de valor válido, distinta de zero.
export const CAPACITY_BUCKETS: { key: string; label: string; min: number | null; max: number | null }[] = [
  { key: "0", label: "0 vagas", min: 0, max: 0 },
  { key: "1-2", label: "1 a 2 vagas", min: 1, max: 2 },
  { key: "3-5", label: "3 a 5 vagas", min: 3, max: 5 },
  { key: "6-10", label: "6 a 10 vagas", min: 6, max: 10 },
  { key: "11-20", label: "11 a 20 vagas", min: 11, max: 20 },
  { key: "21-50", label: "21 a 50 vagas", min: 21, max: 50 },
  { key: "50+", label: "Mais de 50 vagas", min: 51, max: null },
  { key: "nao_informada", label: "Não informada", min: null, max: null },
];

export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";
export const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";
