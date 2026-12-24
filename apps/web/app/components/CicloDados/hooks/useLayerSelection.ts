import { useRef, useState } from 'react';
import { LIVE_GROUPS, type LayerGroupId } from '../layerCatalog';
import {
  DEFAULT_PRESET_OFF,
  offForPreset,
  presetForOff,
  sameOff,
  type PresetId,
  type SelectablePresetId,
} from '../presets';

// O que está ligado no painel de camadas. O padrão é o preset "Infraestrutura"; o que o usuário desliga vai para a URL
// (`?off=`, ids "grupo:opção" separados por "~"), então o link compartilhado mostra o mesmo mapa. Sem `?off=`, vale o
// preset padrão; `?off=none` é "todas ligadas"; o estado nasce da URL e é escrito de volta no próprio clique.

const SEPARATOR = '~';
const ALL_ON_TOKEN = 'none';
const id = (group: LayerGroupId, option: string) => `${group}:${option}`;

function readOff(): Set<string> {
  if (typeof window === 'undefined') return new Set(DEFAULT_PRESET_OFF);
  const raw = new URLSearchParams(window.location.search).get('off');
  if (raw === null) return new Set(DEFAULT_PRESET_OFF);
  if (raw === '' || raw === ALL_ON_TOKEN) return new Set();
  return new Set(raw.split(SEPARATOR).filter(Boolean));
}

function writeOff(off: Set<string>) {
  const url = new URL(window.location.href);
  if (sameOff(off, DEFAULT_PRESET_OFF)) url.searchParams.delete('off');
  else if (off.size === 0) url.searchParams.set('off', ALL_ON_TOKEN);
  else url.searchParams.set('off', [...off].join(SEPARATOR));
  window.history.replaceState({}, '', url.toString());
}

export type LayerSelection = ReturnType<typeof useLayerSelection>;

export function useLayerSelection() {
  const [off, setOff] = useState(readOff);
  // O conjunto mais recente, para dois cliques seguidos antes da próxima renderização não se sobrescreverem.
  const latest = useRef(off);
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);

  const update = (next: Set<string>) => {
    latest.current = next;
    setOff(next);
    writeOff(next);
  };

  const selected = (group: LayerGroupId) => (LIVE_GROUPS.find((g) => g.id === group)?.options ?? []).map((o) => o.name).filter((name) => !off.has(id(group, name)));
  const isOn = (group: LayerGroupId, option: string) => !off.has(id(group, option));

  const toggle = (group: LayerGroupId, option: string) => {
    const next = new Set(latest.current);
    if (!next.delete(id(group, option))) next.add(id(group, option));
    update(next);
  };

  // Liga ou desliga todas as opções de um grupo (ou de todos, sem `group`).
  const setAll = (on: boolean, group?: LayerGroupId) => {
    const next = new Set(latest.current);
    for (const g of LIVE_GROUPS.filter((g) => !group || g.id === group)) {
      for (const o of g.options) {
        if (on) next.delete(id(g.id, o.name));
        else next.add(id(g.id, o.name));
      }
    }
    update(next);
  };

  const allOn = LIVE_GROUPS.every((g) => g.options.every((o) => !off.has(id(g.id, o.name))));

  const preset: PresetId = presetForOff(off);
  const applyPreset = (presetId: SelectablePresetId) => {
    update(new Set(offForPreset(presetId)));
  };

  return { sidebarOpen, setSidebarOpen, selected, isOn, toggle, setAll, allOn, preset, applyPreset };
}
