import { Eye, EyeOff, ChevronDown, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, AlertTriangle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Badge } from '@ameciclo/ui/components/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@ameciclo/ui/components/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@ameciclo/ui/components/select';
import { GROUPS, LIVE_GROUPS, type LayerGroup, type LayerGroupId, type LayerOption } from './layerCatalog';
import { PatternDisplay } from './PatternDisplay';
import { CONTAGEM_METRICS } from './CountMarkers';
import { DataStatusFooter, type DataError } from './DataStatusFooter';
import { PRESETS, PERSONALIZADO_LABEL, PERSONALIZADO_ICON, presetDescription, type SelectablePresetId } from './presets';
import type { LayerSelection } from './hooks/useLayerSelection';

// O painel de camadas, no formato do painel antigo do CicloDados: cada grupo abre e fecha, cada opção é um
// card com olho (ligar/desligar a camada), amostra do padrão e badges de identificação. As seções começam
// colapsadas e há um botão para expandir/recolher todas.

// Badges de identificação de cada opção (padrão do painel antigo).
function OptionBadge({ group, option }: { group: LayerGroupId; option: LayerOption }) {
  if (group === 'contagem') {
    const prefeitura = option.name === 'Contagem da Prefeitura';
    return (
      <span
        className={`size-3 shrink-0 rounded-full ${
          prefeitura ? 'border-2 border-gray-900 bg-white' : 'border-2 border-green-700 bg-green-500'
        }`}
        aria-hidden="true"
      />
    );
  }
  if (group === 'estacionamento') {
    if (option.name === 'Bicicletários') {
      return (
        <div className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-500 shadow-md" aria-hidden="true">
          <span className="text-[10px] font-black text-white" style={{ textShadow: '0 0 1px white' }}>∩</span>
        </div>
      );
    }
    return (
      <div className="flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 shadow-md" aria-hidden="true">
        <svg className="size-2.5 text-white" fill="currentColor" viewBox="0 0 24 24">
          <path d="M5 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm14 0c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm-7-8c-.55 0-1 .45-1 1s.45 1 1 1 1-.45 1-1-.45-1-1-1zm5.5 2.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm-11 0c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5z" />
        </svg>
      </div>
    );
  }
  return null;
}

// Olho dos toggles: verde = tudo ligado, vermelho = parte ligada, cinza cortado = nada ligado.
function VisibilityEye({ state }: { state: 'all' | 'partial' | 'none' }) {
  if (state === 'none') return <EyeOff className="size-4 text-gray-400" aria-hidden="true" />;
  return <Eye className={`size-4 ${state === 'all' ? 'text-green-600' : 'text-red-500'}`} aria-hidden="true" />;
}

// Card de uma opção: olho, rótulo, badge e amostra do padrão (para camadas com traço no mapa).
function OptionItem({
  group,
  option,
  isOn,
  onToggle,
}: {
  group: LayerGroupId;
  option: LayerOption;
  isOn: boolean;
  onToggle: () => void;
}) {
  const hasPattern = !!option.pattern;
  const isContagem = group === 'contagem';
  const isPrefeituraCount = isContagem && option.name === 'Contagem da Prefeitura';
  const selectedCardClass = isContagem
    ? isPrefeituraCount
      ? 'border border-gray-400 bg-white shadow-xs'
      : 'border border-green-600 bg-green-50 shadow-xs'
    : 'border border-teal-200 bg-teal-50 shadow-xs';
  const selectedEyeClass = isContagem ? (isPrefeituraCount ? 'text-gray-900' : 'text-green-700') : 'text-teal-600';
  const selectedLabelClass = isContagem
    ? isPrefeituraCount
      ? 'font-medium text-gray-900'
      : 'font-medium text-green-800'
    : 'font-medium text-teal-700';
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`w-full cursor-pointer rounded-sm p-2 text-left transition-all duration-200 ${
        isOn ? selectedCardClass : 'border border-transparent hover:bg-gray-50'
      } ${hasPattern ? 'block' : 'flex items-center gap-2'}`}
      title={isOn ? `Ocultar ${option.name.toLowerCase()}` : `Exibir ${option.name.toLowerCase()}`}
      aria-pressed={isOn}
      aria-label={`${isOn ? 'Ocultar' : 'Exibir'} ${option.name}`}
    >
      {hasPattern ? (
        <>
          <div className="mb-1 flex items-center gap-2">
            <span className="shrink-0">
              {isOn ? <Eye className={`size-4 ${selectedEyeClass}`} aria-hidden="true" /> : <EyeOff className="size-4 text-gray-400" aria-hidden="true" />}
            </span>
            <span className={`text-sm transition-colors ${isOn ? selectedLabelClass : 'text-gray-700'}`}>{option.name}</span>
          </div>
          <PatternDisplay pattern={option.pattern || 'solid'} color={option.color || '#000'} name={option.name} isPdc={group === 'pdc'} />
        </>
      ) : (
        <>
          <span className="shrink-0">
            {isOn ? <Eye className={`size-4 ${selectedEyeClass}`} aria-hidden="true" /> : <EyeOff className="size-4 text-gray-400" aria-hidden="true" />}
          </span>
          <span className={`text-sm transition-colors ${isOn ? selectedLabelClass : 'text-gray-700'}`}>{option.name}</span>
          <OptionBadge group={group} option={option} />
        </>
      )}
    </button>
  );
}

// Submenu recolhível para as opções de exibição mais extensas (Colorir por), fechado por padrão.
function AdvancedOptions({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 border-t pt-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between rounded-sm p-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 transition-colors hover:bg-gray-50"
      >
        Avançado
        <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <div className="pt-1">{children}</div>}
    </div>
  );
}

// Métricas de coloração dos pontos de perfil no mapa ("Colorir por") e a legenda de cada uma.
export const PERFIL_METRICS: Array<{ key: string; label: string; color: string; legend: Array<{ color: string; label: string }> }> = [
  {
    key: 'acidentes', label: 'Sinistros', color: '#F97316',
    legend: [
      { color: '#F97316', label: 'Sinistro' },
      { color: '#d1d5db', label: 'Sem sinistro' },
    ],
  },
  {
    key: 'motivacao', label: 'Motivação', color: '#8B5CF6',
    legend: [
      { color: '#F97316', label: 'Rápido/prático' },
      { color: '#8B5CF6', label: 'Mais barato' },
      { color: '#3B82F6', label: 'Mais saudável' },
      { color: '#10B981', label: 'Ambiental' },
    ],
  },
  {
    key: 'idades', label: 'Idades', color: '#3B82F6',
    legend: [
      { color: '#3B82F6', label: '18-25' },
      { color: '#60A5FA', label: '26-35' },
      { color: '#93C5FD', label: '36-45' },
      { color: '#BFDBFE', label: '46-60' },
      { color: '#DBEAFE', label: '60+' },
    ],
  },
  {
    key: 'renda', label: 'Renda', color: '#F59E0B',
    legend: [
      { color: '#10B981', label: 'Até 1 SM' },
      { color: '#F59E0B', label: '1 a 2 SM' },
      { color: '#F97316', label: '2 a 5 SM' },
      { color: '#EF4444', label: '+5 SM' },
    ],
  },
  {
    key: 'escolaridade', label: 'Escolaridade', color: '#6366F1',
    legend: [
      { color: '#6366F1', label: 'Fundamental' },
      { color: '#8B5CF6', label: 'Médio' },
      { color: '#A78BFA', label: 'Superior' },
      { color: '#C4B5FD', label: 'Pós-grad' },
    ],
  },
  {
    key: 'raca', label: 'Raça/Cor', color: '#1f2937',
    legend: [
      { color: '#1f2937', label: 'Preta' },
      { color: '#78350f', label: 'Parda' },
      { color: '#fef3c7', label: 'Branca' },
      { color: '#92400e', label: 'Indígena' },
    ],
  },
];

function PerfilMetricSelector({ metric, onChange }: { metric?: string; onChange?: (metric: string) => void }) {
  const current = PERFIL_METRICS.find((m) => m.key === metric) ?? PERFIL_METRICS[0];
  return (
    <div>
      <p className="mb-1.5 text-[11px] text-gray-400">Colorir por:</p>
      <div className="space-y-1">
        {PERFIL_METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => onChange?.(m.key)}
            className={`block w-full cursor-pointer rounded-sm p-2 text-left transition-all duration-200 ${
              m.key === current.key ? 'border border-teal-200 bg-teal-50 shadow-xs' : 'border border-transparent hover:bg-gray-50'
            }`}
            aria-pressed={m.key === current.key}
          >
            <span className="flex items-center gap-2">
              <span className="shrink-0">
                {m.key === current.key ? <Eye className="size-4 text-teal-600" aria-hidden="true" /> : <EyeOff className="size-4 text-gray-400" aria-hidden="true" />}
              </span>
              <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: m.color }} aria-hidden="true" />
              <span className={`text-sm ${m.key === current.key ? 'font-medium text-teal-700' : 'text-gray-700'}`}>{m.label}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1 pt-1">
        {current.legend.map((c) => (
          <span key={c.label} className="flex items-center gap-1 text-[11px] text-gray-600">
            <span className="inline-block size-2 rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ContagemMetricSelector({ metric, onChange }: { metric?: string; onChange?: (metric: string) => void }) {
  const current = CONTAGEM_METRICS.find((m) => m.key === metric) ?? CONTAGEM_METRICS[0];
  return (
    <div>
      <p className="mb-1.5 text-[11px] text-gray-400">Colorir por:</p>
      <div className="space-y-0.5">
        {CONTAGEM_METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => onChange?.(m.key)}
            className={`flex w-full cursor-pointer items-center gap-2 rounded-sm p-1.5 text-left transition-colors ${
              m.key === current.key ? 'border border-green-600 bg-green-50' : 'border border-transparent hover:bg-gray-50'
            }`}
            aria-pressed={m.key === current.key}
          >
            {m.key === current.key ? (
              <Eye className="size-4 shrink-0 text-green-700" aria-hidden="true" />
            ) : (
              <EyeOff className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
            )}
            <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: m.color }} aria-hidden="true" />
            <span className={`text-sm ${m.key === current.key ? 'font-medium text-green-800' : 'text-gray-700'}`}>{m.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function groupToggleAction(selectedCount: number, totalCount: number) {
  const allSelected = selectedCount === totalCount;
  return {
    allSelected,
    setAllTo: !allSelected,
    label: allSelected ? 'Ocultar tudo' : 'Exibir tudo',
  };
}

// Em qual grupo do painel cada fonte de erro aparece (para sinalizar a camada afetada).
const GROUP_ERROR_SOURCES: Partial<Record<LayerGroupId, string[]>> = {
  infra: ['infraestrutura'],
  contagem: ['pontos-contagem'],
  pdc: ['execucao-cicloviaria'],
  estacionamento: ['bicicletarios', 'bikepe'],
  perfil: ['perfil', 'perfil-ciclistas'],
  sinistro: ['sinistros'],
};

function Group({
  group,
  selection,
  open,
  onOpenChange,
  perfilMetric,
  onPerfilMetricChange,
  contagemAnos,
  selectedContagemAnos,
  onToggleContagemAno,
  contagemMetric,
  onContagemMetricChange,
  errorTypes,
}: {
  group: LayerGroup;
  selection: LayerSelection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  perfilMetric?: string;
  onPerfilMetricChange?: (metric: string) => void;
  contagemAnos?: string[];
  selectedContagemAnos?: string[];
  onToggleContagemAno?: (ano: string) => void;
  contagemMetric?: string;
  onContagemMetricChange?: (metric: string) => void;
  errorTypes?: Set<string>;
}) {
  const Icon = group.icon;
  const on = group.options.filter((o) => selection.isOn(group.id, o.name)).length;
  const toggle = groupToggleAction(on, group.options.length);
  const visibilityState = on === 0 ? 'none' : on === group.options.length ? 'all' : 'partial';
  const hasError = (GROUP_ERROR_SOURCES[group.id] ?? []).some((source) => errorTypes?.has(source));

  return (
    <Collapsible open={open && !group.comingSoon} onOpenChange={onOpenChange} className="rounded-sm border bg-white">
      <div className="flex items-center gap-1 p-2">
        <CollapsibleTrigger
          disabled={group.comingSoon}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm p-1 text-left text-sm font-medium text-gray-800 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default disabled:text-gray-400"
          aria-label={group.title}
        >
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{group.title}</span>
          {hasError && (
            <AlertTriangle
              className="size-3.5 shrink-0 text-red-500"
              aria-label="Fonte de dados indisponível"
            />
          )}
          {group.comingSoon ? (
            <Badge variant="secondary">Em breve</Badge>
          ) : (
            <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          )}
        </CollapsibleTrigger>
        {!group.comingSoon && (
          <button
            type="button"
            onClick={() => selection.setAll(toggle.setAllTo, group.id)}
            className="rounded-sm p-1 hover:bg-gray-50"
            aria-label={`${toggle.label} em ${group.title}`}
            title={toggle.label}
          >
            <VisibilityEye state={visibilityState} />
          </button>
        )}
      </div>
      <CollapsibleContent>
        <div className="space-y-1 px-2 pb-2">
          {group.id === 'perfil' ? (
            <div className="flex flex-wrap gap-1.5">
              {group.options.map((option) => {
                const isOn = selection.isOn(group.id, option.name);
                return (
                  <button
                    key={option.name}
                    type="button"
                    onClick={() => selection.toggle(group.id, option.name)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isOn
                        ? 'border-purple-700 bg-purple-500 text-white shadow-xs'
                        : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                    title={isOn ? `Ocultar edição ${option.name}` : `Exibir edição ${option.name}`}
                    aria-pressed={isOn}
                    aria-label={`${isOn ? 'Ocultar' : 'Exibir'} ${option.name}`}
                  >
                    {option.name}
                  </button>
                );
              })}
            </div>
          ) : (
            group.options.map((option) => (
              <OptionItem
                key={option.name}
                group={group.id}
                option={option}
                isOn={selection.isOn(group.id, option.name)}
                onToggle={() => selection.toggle(group.id, option.name)}
              />
            ))
          )}
          {group.id === 'perfil' && (
            <AdvancedOptions>
              <PerfilMetricSelector metric={perfilMetric} onChange={onPerfilMetricChange} />
            </AdvancedOptions>
          )}
          {group.id === 'contagem' && contagemAnos && contagemAnos.length > 0 && (
            <div className="mt-2 border-t pt-2">
              <p className="mb-1.5 text-[11px] text-gray-400">Anos das contagens:</p>
              <div className="flex flex-wrap gap-1.5">
                {contagemAnos.map((ano) => {
                  const isOn = (selectedContagemAnos ?? contagemAnos).includes(ano);
                  return (
                    <button
                      key={ano}
                      type="button"
                      onClick={() => onToggleContagemAno?.(ano)}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isOn
                          ? 'border-green-700 bg-green-500 text-white shadow-xs'
                          : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
                      }`}
                      title={isOn ? `Ocultar contagens de ${ano}` : `Exibir contagens de ${ano}`}
                      aria-pressed={isOn}
                      aria-label={`${isOn ? 'Ocultar' : 'Exibir'} contagens de ${ano}`}
                    >
                      {ano}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {group.id === 'contagem' && (
            <AdvancedOptions>
              <ContagemMetricSelector metric={contagemMetric} onChange={onContagemMetricChange} />
            </AdvancedOptions>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function LeftSidebar({
  selection,
  perfilMetric,
  onPerfilMetricChange,
  contagemAnos,
  selectedContagemAnos,
  onToggleContagemAno,
  contagemMetric,
  onContagemMetricChange,
  errors = [],
  onReload,
}: {
  selection: LayerSelection;
  perfilMetric?: string;
  onPerfilMetricChange?: (metric: string) => void;
  contagemAnos?: string[];
  selectedContagemAnos?: string[];
  onToggleContagemAno?: (ano: string) => void;
  contagemMetric?: string;
  onContagemMetricChange?: (metric: string) => void;
  errors?: DataError[];
  onReload?: () => void;
}) {
  const { sidebarOpen: isOpen, setSidebarOpen, allOn, setAll } = selection;
  const errorTypes = new Set(errors.map((e) => e.type));
  const hasErrors = errors.length > 0;

  // Seções começam colapsadas; o conjunto controla o estado de todas para o botão de expandir/recolher todas.
  const [openGroups, setOpenGroups] = useState<Set<LayerGroupId>>(new Set());
  const toggleGroup = (id: LayerGroupId, open: boolean) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const expandAll = () => setOpenGroups(new Set(GROUPS.filter((g) => !g.comingSoon).map((g) => g.id)));
  const collapseAll = () => setOpenGroups(new Set());
  const allCollapsed = openGroups.size === 0;
  const globalVisibility = allOn
    ? 'all'
    : LIVE_GROUPS.some((group) => group.options.some((option) => selection.isOn(group.id, option.name)))
      ? 'partial'
      : 'none';

  const handleClass =
    'flex h-11 w-11 items-center justify-center rounded-full border-2 border-ameciclo bg-ameciclo text-white shadow-xl transition-colors hover:bg-teal-700 md:h-9 md:w-9';

  return (
    <aside
      className={`relative flex shrink-0 flex-col border-r bg-gray-50 transition-all duration-300 ${
        isOpen ? 'w-72 overflow-visible' : 'w-0 overflow-hidden'
      }`}
      style={{ height: '100%' }}
      aria-label="Camadas de dados"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-gray-200 p-3">
        <h2 className="font-semibold text-gray-800">Camadas de dados</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAll(!allOn)}
            className="rounded-sm p-1 hover:bg-gray-200"
            aria-label={allOn ? 'Ocultar todas as camadas do mapa' : 'Exibir todas as camadas do mapa'}
            title={allOn ? 'Ocultar todas as camadas' : 'Exibir todas as camadas'}
          >
            <VisibilityEye state={globalVisibility} />
          </button>
          <button
            type="button"
            onClick={allCollapsed ? expandAll : collapseAll}
            className="rounded-sm p-1 hover:bg-gray-200"
            aria-label={allCollapsed ? 'Expandir todas as seções de filtros' : 'Minimizar todas as seções de filtros'}
            title={allCollapsed ? 'Expandir todas as seções' : 'Minimizar todas as seções'}
            aria-expanded={!allCollapsed}
          >
            {allCollapsed ? <ChevronsUpDown className="size-4" aria-hidden="true" /> : <ChevronsDownUp className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="shrink-0 border-b border-gray-200 px-3 py-2.5">
        <label htmlFor="visao-inicial" className="mb-1.5 block text-sm font-medium text-gray-800">
          Visão inicial
        </label>
        <Select
          value={selection.preset}
          onValueChange={(value) => {
            if (value !== 'personalizado') selection.applyPreset(value as SelectablePresetId);
          }}
        >
          <SelectTrigger
            id="visao-inicial"
            className="h-auto w-full rounded-sm border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-800 shadow-none focus-visible:ring-2 focus-visible:ring-ameciclo"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="z-[90]">
            {PRESETS.map((preset) => {
              const Icon = preset.icon;
              return (
                <SelectItem key={preset.id} value={preset.id}>
                  <span className="flex items-center gap-2">
                    <Icon className="size-4 shrink-0 text-ameciclo" aria-hidden="true" />
                    {preset.label}
                  </span>
                </SelectItem>
              );
            })}
            {selection.preset === 'personalizado' && (
              <SelectItem value="personalizado">
                <span className="flex items-center gap-2">
                  <PERSONALIZADO_ICON className="size-4 shrink-0 text-gray-500" aria-hidden="true" />
                  {PERSONALIZADO_LABEL}
                </span>
              </SelectItem>
            )}
          </SelectContent>
        </Select>
        <p className="mt-1.5 text-xs text-gray-500">{presetDescription(selection.preset)}</p>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {GROUPS.map((group) => (
          <Group
            key={group.id}
            group={group}
            selection={selection}
            open={openGroups.has(group.id)}
            onOpenChange={(open) => toggleGroup(group.id, open)}
            perfilMetric={perfilMetric}
            onPerfilMetricChange={onPerfilMetricChange}
            contagemAnos={contagemAnos}
            selectedContagemAnos={selectedContagemAnos}
            onToggleContagemAno={onToggleContagemAno}
            contagemMetric={contagemMetric}
            onContagemMetricChange={onContagemMetricChange}
            errorTypes={errorTypes}
          />
        ))}
      </div>

      <DataStatusFooter errors={errors} onReload={onReload} />

      {/* Alça do painel: mesmo botão/lugar nos dois estados, na borda direita da sidebar. */}
      {isOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className={`absolute right-0 top-1/2 z-60 -translate-y-1/2 translate-x-1/2 ${handleClass}`}
          aria-label="Minimizar o painel de camadas"
          aria-expanded={isOpen}
          title="Minimizar painel de camadas"
        >
          <ChevronLeft className="size-5 md:size-4" aria-hidden="true" />
          {hasErrors && (
            <span
              className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-red-600"
              aria-hidden="true"
            />
          )}
        </button>
      )}

      {!isOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className={`fixed left-2 top-1/2 z-60 -translate-y-1/2 md:left-4 ${handleClass}`}
          aria-label={hasErrors ? 'Expandir o painel de camadas (há serviços offline)' : 'Expandir o painel de camadas'}
          aria-expanded="false"
          title="Expandir painel de camadas"
        >
          <ChevronRight className="size-5 md:size-4" aria-hidden="true" />
          {hasErrors && (
            <span
              className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-red-600"
              aria-hidden="true"
            />
          )}
        </button>
      )}
    </aside>
  );
}
