import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  notFound: () => new Error("notFound"),
}));
vi.mock("@tanstack/react-query", () => ({ useSuspenseQuery: () => ({ data: {} }) }));
vi.mock("~/queries/dados.vias-inseguras", () => ({ viaQueryOptions: () => ({}) }));
vi.mock("~/components/Commom/Banner", () => ({ default: () => null }));
vi.mock("~/components/Commom/Breadcrumb", () => ({ default: () => null }));
vi.mock("~/components/Commom/RouteBoundaries", () => ({
  RouteLoading: () => null,
  RouteErrorBoundary: () => null,
}));
vi.mock("~/components/ViasInseguras/ViaPagina", () => ({ default: () => null }));

import { Route } from "../app/routes/dados.viasinseguras.$slug";

type MetaTag = { title?: string; property?: string; content?: string };
type LinkTag = { rel: string; href: string };
type HeadResult = { meta: MetaTag[]; links: LinkTag[] };
type HeadHandler = (input: { params: { slug: string }; loaderData: { name: string } }) => HeadResult;

const head = (Route as unknown as { options: { head: HeadHandler } }).options.head;

describe("Vias Inseguras route head", () => {
  it("uses the route slug instead of the display name in canonical and og:url", () => {
    const slug = "via-sintetica";
    const { meta, links } = head({ params: { slug }, loaderData: { name: "Via Sintética" } });
    const canonical = links.find((link) => link.rel === "canonical")?.href;
    const ogUrl = meta.find((tag) => tag.property === "og:url")?.content;

    expect(canonical).toBe(`https://ameciclo.org/dados/viasinseguras/${slug}`);
    expect(ogUrl).toBe(canonical);
    const lastSegment = new URL(canonical ?? "").pathname.split("/").pop();
    expect(decodeURIComponent(lastSegment ?? "")).toBe(slug);
  });

  it("keeps the display name in the page title", () => {
    const { meta } = head({ params: { slug: "via-sintetica" }, loaderData: { name: "Via Sintética" } });

    expect(meta.find((tag) => tag.title)?.title).toContain("Via Sintética");
  });
});
