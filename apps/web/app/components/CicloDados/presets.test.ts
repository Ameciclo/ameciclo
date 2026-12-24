import { describe, expect, it } from "vitest";
import { infraOptions, pdcOptions, perfilOptions, sinistroOptions } from "./layerCatalog";
import { DEFAULT_PRESET_ID, offForPreset, presetForOff } from "./presets";

const isOn = (off: string[], optionId: string) => !off.includes(optionId);

describe("presets de camadas", () => {
  it("usa Infraestrutura como padrão", () => {
    expect(DEFAULT_PRESET_ID).toBe("infraestrutura");
  });

  it("Infraestrutura liga ciclovias, ciclofaixas, bicicletários, Bike PE e Contagem da Ameciclo e deixa o resto desligado", () => {
    const off = offForPreset("infraestrutura");
    expect(isOn(off, "infra:Ciclovia")).toBe(true);
    expect(isOn(off, "infra:Ciclofaixa")).toBe(true);
    expect(isOn(off, "estacionamento:Bicicletários")).toBe(true);
    expect(isOn(off, "estacionamento:Estações de Bike PE")).toBe(true);
    expect(isOn(off, "contagem:Contagem da Ameciclo")).toBe(true);
    expect(isOn(off, "infra:Ciclorrota")).toBe(false);
    expect(isOn(off, "infra:Calçada compartilhada")).toBe(false);
    expect(isOn(off, "contagem:Contagem da Prefeitura")).toBe(false);
    expect(isOn(off, "pdc:PDC Realizado Designado")).toBe(false);
    expect(isOn(off, "perfil:2024")).toBe(false);
    expect(isOn(off, `sinistro:${sinistroOptions[0].name}`)).toBe(false);
  });

  it("Pesquisas da Ameciclo liga Contagem da Ameciclo e Perfil, sem Prefeitura", () => {
    const off = offForPreset("pesquisas");
    expect(isOn(off, "contagem:Contagem da Ameciclo")).toBe(true);
    expect(isOn(off, "contagem:Contagem da Prefeitura")).toBe(false);
    for (const year of perfilOptions) expect(isOn(off, `perfil:${year}`)).toBe(true);
    expect(isOn(off, "infra:Ciclovia")).toBe(false);
    expect(isOn(off, "pdc:PDC Realizado Designado")).toBe(false);
    expect(isOn(off, "estacionamento:Bicicletários")).toBe(false);
  });

  it("Segurança viária liga todas as severidades de Sinistros e desliga o resto", () => {
    const off = offForPreset("seguranca");
    for (const option of sinistroOptions) expect(isOn(off, `sinistro:${option.name}`)).toBe(true);
    expect(isOn(off, "infra:Ciclovia")).toBe(false);
    expect(isOn(off, "contagem:Contagem da Ameciclo")).toBe(false);
    expect(isOn(off, "perfil:2024")).toBe(false);
  });

  it("Planejamento cicloviário liga toda a infraestrutura e o PDC, sem Sinistros", () => {
    const off = offForPreset("planejamento");
    for (const option of infraOptions) expect(isOn(off, `infra:${option.name}`)).toBe(true);
    for (const option of pdcOptions) expect(isOn(off, `pdc:${option.name}`)).toBe(true);
    expect(isOn(off, `sinistro:${sinistroOptions[0].name}`)).toBe(false);
    expect(isOn(off, "contagem:Contagem da Ameciclo")).toBe(false);
    expect(isOn(off, "estacionamento:Bicicletários")).toBe(false);
  });

  it("Todas as camadas deixa tudo ligado e Personalizado aparece para seleções manuais", () => {
    expect(offForPreset("todas")).toEqual([]);
    expect(presetForOff(new Set())).toBe("todas");
    expect(presetForOff(new Set(["infra:Ciclovia"]))).toBe("personalizado");
  });

  it("reconhece o preset a partir das opções desligadas", () => {
    for (const preset of ["infraestrutura", "pesquisas", "seguranca", "planejamento", "todas"] as const) {
      expect(presetForOff(new Set(offForPreset(preset)))).toBe(preset);
    }
  });
});
