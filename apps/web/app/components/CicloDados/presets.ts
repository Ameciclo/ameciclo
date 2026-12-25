import { AlertTriangle, ClipboardList, Layers3, Map, Route, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import {
  LIVE_GROUPS,
  infraOptions,
  pdcOptions,
  perfilOptions,
  sinistroOptions,
  type LayerGroupId,
} from './layerCatalog';

// "Visões iniciais" do mapa: conjuntos temáticos que ligam/desligam camadas de uma vez.
// O estado das camadas continua sendo um conjunto de opções desligadas (`grupo:opção`) na URL (?off=).

export type SelectablePresetId = 'infraestrutura' | 'pesquisas' | 'seguranca' | 'planejamento' | 'todas';
export type PresetId = SelectablePresetId | 'personalizado';

export type LayerPreset = {
  id: SelectablePresetId;
  label: string;
  description: string;
  icon: LucideIcon;
  // Opções desligadas quando o preset é aplicado (vazio = todas ligadas).
  off: string[];
};

const id = (group: LayerGroupId, option: string) => `${group}:${option}`;

const ALL_OPTION_IDS = LIVE_GROUPS.flatMap((group) => group.options.map((option) => id(group.id, option.name)));
const offForOn = (on: string[]) => ALL_OPTION_IDS.filter((optionId) => !on.includes(optionId));

// Paraciclos ainda não é uma camada do Atlas; entram os bicicletários e as estações Bike PE.
// A Contagem da Ameciclo acompanha a infraestrutura no padrão de abertura.
const INFRAESTRUTURA_ON = [
  id('infra', 'Ciclovia'),
  id('infra', 'Ciclofaixa'),
  id('estacionamento', 'Bicicletários'),
  id('estacionamento', 'Estações de Bike PE'),
  id('contagem', 'Contagem da Ameciclo'),
];

// Contagem da Prefeitura fica de fora; só a Ameciclo e as edições do perfil entram.
const PESQUISAS_ON = [
  id('contagem', 'Contagem da Ameciclo'),
  ...perfilOptions.map((year) => id('perfil', year)),
];

// Sinistros com vítima: todas as severidades.
const SEGURANCA_ON = sinistroOptions.map((option) => id('sinistro', option.name));

// Infraestrutura existente (todas as quatro) + PDC. Sinistros ficam desligados (cruzamento manual).
const PLANEJAMENTO_ON = [
  ...infraOptions.map((option) => id('infra', option.name)),
  ...pdcOptions.map((option) => id('pdc', option.name)),
];

export const PRESETS: LayerPreset[] = [
  {
    id: 'infraestrutura',
    label: 'Infraestrutura',
    description: 'Ciclovias, ciclofaixas, bicicletários, estações Bike PE e contagem da Ameciclo.',
    icon: Route,
    off: offForOn(INFRAESTRUTURA_ON),
  },
  {
    id: 'pesquisas',
    label: 'Pesquisas da Ameciclo',
    description: 'Contagens da Ameciclo e perfil de ciclistas.',
    icon: ClipboardList,
    off: offForOn(PESQUISAS_ON),
  },
  {
    id: 'seguranca',
    label: 'Segurança viária',
    description: 'Sinistros com vítima (vias inseguras do SAMU).',
    icon: AlertTriangle,
    off: offForOn(SEGURANCA_ON),
  },
  {
    id: 'planejamento',
    label: 'Planejamento cicloviário',
    description: 'Infraestrutura existente e Plano Diretor Cicloviário.',
    icon: Map,
    off: offForOn(PLANEJAMENTO_ON),
  },
  {
    id: 'todas',
    label: 'Todas as camadas',
    description: 'Todas as camadas ativas.',
    icon: Layers3,
    off: [],
  },
];

export const DEFAULT_PRESET_ID: SelectablePresetId = 'infraestrutura';
export const DEFAULT_PRESET_OFF = PRESETS.find((preset) => preset.id === DEFAULT_PRESET_ID)?.off ?? [];
export const PERSONALIZADO_LABEL = 'Personalizado';
export const PERSONALIZADO_ICON = SlidersHorizontal;

export function presetIcon(preset: PresetId): LucideIcon {
  if (preset === 'personalizado') return PERSONALIZADO_ICON;
  return PRESETS.find((item) => item.id === preset)?.icon ?? Layers3;
}

export function presetLabel(preset: PresetId): string {
  return PRESETS.find((item) => item.id === preset)?.label ?? PERSONALIZADO_LABEL;
}

export function presetDescription(preset: PresetId): string {
  if (preset === 'personalizado') return 'Você alterou as camadas manualmente.';
  return PRESETS.find((item) => item.id === preset)?.description ?? '';
}

export function offForPreset(preset: SelectablePresetId): string[] {
  return PRESETS.find((item) => item.id === preset)?.off ?? [];
}

export function sameOff(a: ReadonlySet<string>, b: readonly string[]): boolean {
  return a.size === b.length && b.every((optionId) => a.has(optionId));
}

// Qual preset corresponde ao estado atual (ou "personalizado").
export function presetForOff(off: ReadonlySet<string>): PresetId {
  for (const preset of PRESETS) {
    if (sameOff(off, preset.off)) return preset.id;
  }
  return 'personalizado';
}
