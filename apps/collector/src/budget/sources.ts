// CKAN resource identifiers and download URLs can change; discover them each run.
export const BUDGET_SOURCES = {
  recife: {
    catalog: "https://dados.recife.pe.gov.br/api/3/action/package_show?id=despesas-orcamentarias",
    resourceName: /despesa funcional program[aá]tica/i,
  },
  "recife-detalhada": {
    // 2011-2023 annual files, one detailed execution per empenho movement.
    catalog: "https://dados.recife.pe.gov.br/api/3/action/package_show?id=despesas-orcamentarias",
    resourceName: /despesas or[çc]ament[áa]rias/i,
  },
  pe: {
    catalog: "https://dados.pe.gov.br/api/3/action/package_show?id=todas-despesas-detalhadas",
    resourceName: /despesas[_ ]detalhadas/i,
  },
  "pe-loa": {
    catalog: "https://dados.pe.gov.br/api/3/action/package_show?id=lei-orcamentaria-anual-loa-2025-despesa-e-receita-estado-de-pernambuco",
    resourceName: /despesa\s+loa/i,
  },
} as const;

export type BudgetEntity = keyof typeof BUDGET_SOURCES;
export type Resource = { id: string; name: string; format: string; url: string; last_modified?: string | null; size?: number | null; state?: string };

export function selectResource(entity: BudgetEntity, year: number, resources: Resource[]): Resource {
  const candidates = resources.filter((r) =>
    r.state !== "deleted" && r.format?.replace(/^\./, "").toUpperCase() === "CSV" &&
    BUDGET_SOURCES[entity].resourceName.test(r.name) &&
    new RegExp(`(?:^|[^0-9])${year}(?:[^0-9]|$)`).test(r.name),
  );
  if (candidates.length !== 1) throw new Error(`Esperado um CSV para ${entity}/${year}; encontrados ${candidates.length}. Revisão manual necessária.`);
  const resource = candidates[0]!;
  const url = new URL(resource.url);
  const allowed = entity === "recife" || entity === "recife-detalhada" ? ["dados.recife.pe.gov.br"] : ["dados.pe.gov.br", "www.dados.pe.gov.br"];
  if (url.protocol !== "https:" || !allowed.includes(url.hostname)) throw new Error("URL do recurso fora do portal oficial");
  return resource;
}

export async function discoverResource(entity: BudgetEntity, year: number): Promise<Resource> {
  const response = await fetch(BUDGET_SOURCES[entity].catalog, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`CKAN ${entity}: HTTP ${response.status}`);
  const data = await response.json() as { success?: boolean; result?: { resources?: Resource[] } };
  if (!data.success || !Array.isArray(data.result?.resources)) throw new Error(`Resposta CKAN inválida: ${entity}`);
  return selectResource(entity, year, data.result.resources);
}
