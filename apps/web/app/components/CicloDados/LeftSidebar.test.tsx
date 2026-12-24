import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { infraOptions } from "./layerCatalog";
import { groupToggleAction, LeftSidebar } from "./LeftSidebar";
import type { LayerSelection } from "./hooks/useLayerSelection";

function renderSidebar(selected: string[]) {
  const selectedSet = new Set(selected);
  const selection: LayerSelection = {
    sidebarOpen: true,
    setSidebarOpen: () => undefined,
    selected: () => selected,
    isOn: (group, option) => selectedSet.has(`${group}:${option}`),
    toggle: () => undefined,
    setAll: () => undefined,
    allOn: false,
    preset: "infraestrutura",
    applyPreset: () => undefined,
  };
  return renderToStaticMarkup(<LeftSidebar selection={selection} />);
}

describe("groupToggleAction", () => {
  it("announces and applies Exibir tudo with zero or partial selection", () => {
    expect(groupToggleAction(0, 2)).toEqual({ allSelected: false, setAllTo: true, label: "Exibir tudo" });
    expect(groupToggleAction(1, 2)).toEqual({ allSelected: false, setAllTo: true, label: "Exibir tudo" });
  });

  it("announces and applies Ocultar tudo when the whole group is selected", () => {
    expect(groupToggleAction(2, 2)).toEqual({ allSelected: true, setAllTo: false, label: "Ocultar tudo" });
  });
});

describe("LeftSidebar group action", () => {
  const title = "Infraestrutura cicloviária";
  const total = infraOptions.length;

  it.each([
    { selectedCount: 0, label: "Exibir tudo" },
    { selectedCount: 1, label: "Exibir tudo" },
    { selectedCount: total - 1, label: "Exibir tudo" },
    { selectedCount: total, label: "Ocultar tudo" },
  ])("labels the group button for $selectedCount/$total as $label", ({ selectedCount, label }) => {
    const selected = infraOptions.slice(0, selectedCount).map((option) => `infra:${option.name}`);
    const html = renderSidebar(selected);
    const button = html.match(/<button[^>]*aria-label="([^"]*em Infraestrutura cicloviária)"[^>]*>/);
    expect(button?.[1]).toBe(`${label} em ${title}`);
    expect(button?.[0]).toContain(`title="${label}"`);
  });
});
