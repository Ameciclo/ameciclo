import type { ReactNode } from "react";

import { ACCESS_CLASS_LABELS, CAPACITY_BUCKETS, DESTINATION_CATEGORY_LABELS, OSM_ATTRIBUTION, OSM_COPYRIGHT_URL, PARKING_TYPE_LABELS, type AccessClass } from "@ameciclo/db/parking-dictionary";

// Compartilhado do observatório de paraciclos: formatadores em pt-BR, rótulos,
// cores, link para o objeto original no OSM e a ressalva obrigatória (PRD §9).

export const n = (value: number | null | undefined) => (value === null || value === undefined ? "—" : value.toLocaleString("pt-BR"));
export const n1 = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
export const n2 = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
export const pct1 = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const meters = (value: number | null | undefined) => {
  if (value === null || value === undefined) return "—";
  return value < 1000 ? `${n(Math.round(value))} m` : `${n1(value / 1000)} km`;
};
export const km = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${n1(value)} km`);
export const perKm2 = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${n2(value)}/km²`);
export const porKm = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${n2(value)}/km`);

export const accessClassLabel = (key: string) => ACCESS_CLASS_LABELS[key as AccessClass] ?? key;
export const parkingTypeLabel = (value: string | null | undefined) => (value ? PARKING_TYPE_LABELS[value] ?? value : "Não informado");
export const capacityLabel = (capacity: number | null) => (capacity === null ? "Não informada" : `${n(capacity)} ${capacity === 1 ? "vaga" : "vagas"}`);
export const destinationCategoryLabel = (key: string) => DESTINATION_CATEGORY_LABELS[key as keyof typeof DESTINATION_CATEGORY_LABELS] ?? key;
export const capacityBucketLabel = (key: string) => CAPACITY_BUCKETS.find((b) => b.key === key)?.label ?? key;

// Acesso também por cor — mas nunca só por cor: cada classe tem rótulo próprio.
export const ACCESS_CLASS_STYLES: Record<string, string> = {
  livre: "bg-emerald-100 text-emerald-800",
  condicionado: "bg-amber-100 text-amber-800",
  restrito: "bg-red-100 text-red-800",
  nao_informado: "bg-gray-100 text-gray-700",
  outro: "bg-gray-100 text-gray-700",
};

export const ACCESS_CLASS_COLORS: Record<string, string> = {
  livre: "#059669",
  condicionado: "#d97706",
  restrito: "#dc2626",
  nao_informado: "#9ca3af",
  outro: "#6b7280",
};

export const CAPACITY_COLOR = "#0d9488";

/** O link "Ver/editar no OpenStreetMap" aponta ao elemento correto (PRD §2.4). */
export const osmUrl = (osmType: string, osmId: number) => `https://www.openstreetmap.org/${osmType}/${osmId}`;

/** Seção com título e margem padrão das páginas de observatório. */
export function Section({ id, title, description, children, aside }: { id?: string; title: string; description?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">{title}</h2>
          {description && <p className="mt-1 max-w-prose text-sm leading-relaxed text-gray-600">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Distribuição de uma categorização: rótulo, número e barra proporcional. */
export function Distribution({ rows, total, emptyText = "Sem registros" }: { rows: { label: string; value: number; color?: string }[]; total?: number; emptyText?: string }) {
  if (rows.length === 0) return <p className="py-4 text-sm text-muted-foreground">{emptyText}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-1.5">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 text-sm">
          <span className="truncate text-gray-700" title={row.label}>
            {row.label}
          </span>
          <span className="tabular-nums text-gray-500">{n(row.value)}</span>
          <span className="col-span-2 flex h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <span
              className="h-full rounded-full"
              style={{ width: `${(row.value / max) * 100}%`, backgroundColor: row.color ?? "var(--color-ameciclo)" }}
            />
          </span>
        </li>
      ))}
      {total !== undefined && total > 0 && (
        <li className="pt-1 text-xs text-gray-500">
          Universo: {n(total)} locais mapeados no território selecionado.
        </li>
      )}
    </ul>
  );
}

/** Atribuição visível do OSM, no mapa e no contexto de reutilização (PRD §9). */
export function OsmAttribution({ compact }: { compact?: boolean }) {
  if (compact) {
    return (
      <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noreferrer" className="text-xs text-gray-500 underline underline-offset-2">
        {OSM_ATTRIBUTION}
      </a>
    );
  }
  return (
    <p className="text-sm text-gray-600">
      Dados do OpenStreetMap (<a href={OSM_COPYRIGHT_URL} className="text-ameciclo underline underline-offset-2">{OSM_ATTRIBUTION}</a>), disponíveis sob a licença ODbL. Ausência de
      registro não comprova inexistência da infraestrutura.
    </p>
  );
}

/** A ressalva padrão do PRD, na íntegra. */
export function Ressalva() {
  return (
    <p className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm leading-relaxed text-gray-600">
      Os dados deste observatório são provenientes do OpenStreetMap e representam a infraestrutura e os equipamentos urbanos mapeados na data indicada. A ausência de um registro não
      comprova a inexistência da infraestrutura. As capacidades correspondem apenas aos valores informados. As distâncias são calculadas em linha reta e não representam necessariamente
      percursos acessíveis. O observatório não avalia qualidade, segurança, conservação ou disponibilidade de vagas em tempo real.
    </p>
  );
}

/** Estado explícito de indisponibilidade: nunca um número de reserva. */
export function Indisponivel({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
      <p className="text-gray-800">{title}</p>
      <p className="mt-1 text-sm text-gray-500">{text}</p>
    </div>
  );
}
