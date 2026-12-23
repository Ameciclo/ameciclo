import { Eye, EyeOff, ChevronDown, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, BarChart3 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@ameciclo/ui/components/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@ameciclo/ui/components/collapsible';
import { GROUPS, type LayerGroup, type LayerGroupId, type LayerOption } from './layerCatalog';
import { PatternDisplay } from './PatternDisplay';
import type { LayerSelection } from './hooks/useLayerSelection';

// O painel de camadas, no formato do painel antigo do CicloDados: cada grupo abre e fecha, cada opção é um
// card com olho (ligar/desligar a camada), amostra do padrão e badges de identificação. As seções começam
// colapsadas e há um botão para expandir/recolher todas.

// Badges de identificação de cada opção (padrão do painel antigo).
function OptionBadge({ group, option }: { group: LayerGroupId; option: LayerOption }) {
  if (group === 'contagem') {
    const prefeitura = option.name === 'Contagem da Prefeitura';
    return (
      <div
        className={`flex items-center gap-1 rounded-sm border-2 px-1 py-0.5 text-[8px] ${
          prefeitura ? 'border-black bg-white text-black' : 'border-green-700 bg-green-500 text-white'
        }`}
        aria-hidden="true"
      >
        <BarChart3 className="size-2" strokeWidth={2} />
        <span className="font-bold">0</span>
      </div>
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
  if (group === 'perfil') {
    return (
      <div className="rounded-sm border-2 border-purple-700 bg-purple-500 px-1 py-0.5 text-[8px] font-bold text-white" aria-hidden="true">
        Edição
      </div>
    );
  }
  return null;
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
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`w-full cursor-pointer rounded-sm p-2 text-left transition-all duration-200 ${
        isOn ? 'border border-teal-200 bg-teal-50 shadow-xs' : 'border border-transparent hover:bg-gray-50'
      } ${hasPattern ? 'block' : 'flex items-center gap-2'}`}
      title={isOn ? `Ocultar ${option.name.toLowerCase()}` : `Exibir ${option.name.toLowerCase()}`}
      aria-pressed={isOn}
      aria-label={`${isOn ? 'Ocultar' : 'Exibir'} ${option.name}`}
    >
      {hasPattern ? (
        <>
          <div className="mb-1 flex items-center gap-2">
            <span className="shrink-0">
              {isOn ? <Eye className="size-4 text-teal-600" aria-hidden="true" /> : <EyeOff className="size-4 text-gray-400" aria-hidden="true" />}
            </span>
            <span className={`text-sm transition-colors ${isOn ? 'font-medium text-teal-700' : 'text-gray-700'}`}>{option.name}</span>
          </div>
          <PatternDisplay pattern={option.pattern || 'solid'} color={option.color || '#000'} name={option.name} isPdc={group === 'pdc'} />
        </>
      ) : (
        <>
          <span className="shrink-0">
            {isOn ? <Eye className="size-4 text-teal-600" aria-hidden="true" /> : <EyeOff className="size-4 text-gray-400" aria-hidden="true" />}
          </span>
          <span className={`text-sm transition-colors ${isOn ? 'font-medium text-teal-700' : 'text-gray-700'}`}>{option.name}</span>
          <OptionBadge group={group} option={option} />
        </>
      )}
    </button>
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

function Group({
  group,
  selection,
  open,
  onOpenChange,
}: {
  group: LayerGroup;
  selection: LayerSelection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const Icon = group.icon;
  const on = group.options.filter((o) => selection.isOn(group.id, o.name)).length;
  const toggle = groupToggleAction(on, group.options.length);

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
            {toggle.allSelected ? <Eye className="size-4 text-teal-600" aria-hidden="true" /> : <EyeOff className="size-4 text-gray-400" aria-hidden="true" />}
          </button>
        )}
      </div>
      <CollapsibleContent>
        <div className="space-y-1 px-2 pb-2">
          {group.options.map((option) => (
            <OptionItem
              key={option.name}
              group={group.id}
              option={option}
              isOn={selection.isOn(group.id, option.name)}
              onToggle={() => selection.toggle(group.id, option.name)}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function LeftSidebar({ selection }: { selection: LayerSelection }) {
  const { sidebarOpen: isOpen, setSidebarOpen, allOn, setAll } = selection;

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

  return (
    <aside
      className={`flex shrink-0 flex-col overflow-hidden border-r bg-gray-50 transition-all duration-300 ${isOpen ? 'w-72' : 'w-0'}`}
      style={{ height: '100%' }}
      aria-label="Camadas de dados"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-gray-200 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 hover:bg-gray-200"
            aria-label="Minimizar o painel de camadas"
            aria-expanded={isOpen}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <h2 className="font-semibold text-gray-800">Camadas de dados</h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setAll(!allOn)}
            className="rounded-sm p-1 hover:bg-gray-200"
            aria-label={allOn ? 'Ocultar todas as camadas do mapa' : 'Exibir todas as camadas do mapa'}
            title={allOn ? 'Ocultar todas as camadas' : 'Exibir todas as camadas'}
          >
            {allOn ? <Eye className="size-4 text-teal-600" aria-hidden="true" /> : <EyeOff className="size-4 text-gray-400" aria-hidden="true" />}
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

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {GROUPS.map((group) => (
          <Group
            key={group.id}
            group={group}
            selection={selection}
            open={openGroups.has(group.id)}
            onOpenChange={(open) => toggleGroup(group.id, open)}
          />
        ))}
      </div>

      {!isOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="fixed left-2 top-1/2 z-60 -translate-y-1/2 rounded-full border-2 border-blue-500 bg-blue-500 p-3 shadow-xl hover:bg-blue-600 md:left-4 md:bg-white md:p-2 md:hover:bg-gray-100"
          aria-label="Expandir o painel de camadas"
          aria-expanded="false"
        >
          <ChevronRight className="size-6 text-white md:size-4 md:text-gray-700" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}
