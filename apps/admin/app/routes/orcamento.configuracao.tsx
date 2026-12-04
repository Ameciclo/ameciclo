import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AdminTopbar } from "~/components/AdminTopbar";
import { initialBudgetCatalog } from "@ameciclo/db/budget-catalog-seed";
import { loadSharedBudgetCatalog, saveSharedBudgetCatalog } from "~/queries/orcamento";

export const Route = createFileRoute("/orcamento/configuracao")({ component: ConfiguracaoOrcamento });

type Item = {
  id: string; ente: string; exercicio: number; nivel: string; programa_codigo: string;
  acao_codigo: string; acao_nome_original: string; subacao_codigo: string | null; subacao_nome_original: string | null;
  orgao_codigo: string | null; inclusao_proposta: string; modos_propostos: string[];
  justificativa_ia?: string; justificativa_configuracao?: string; status_revisao: string;
  evidencia_configuracao_url?: string;
  status_validacao_humana?: "pendente" | "aprovada" | "rejeitada";
  revisor?: string; data_revisao?: string; nota_validacao?: string;
  proposta_original?: { inclusao: string; modos: string[] };
  evidencia?: { url?: string; localizador?: string; trecho_curto?: string };
  limites?: string; [key: string]: unknown;
};
type Catalog = { metadata: Record<string, unknown>; fontes: unknown[]; classificacoes: Item[] };

const INITIAL = initialBudgetCatalog as Catalog;
const STORAGE_KEY = "ameciclo.orcamento.configuracao.v1";
const INCLUSION = [
  ["incluída", "Incluída"], ["pendente", "Pendente"], ["fora_do_escopo", "Fora do escopo"],
] as const;
const MODES = [
  ["indeterminado", "Indeterminado"], ["pedestre", "A pé"], ["bicicleta", "Bicicleta"],
  ["onibus", "Ônibus"], ["transporte_coletivo", "Transporte coletivo"], ["trilhos", "Trilhos"],
  ["automovel", "Automóvel"], ["motocicleta", "Motocicleta"], ["mobilidade_ativa_sem_divisao", "Mobilidade ativa sem divisão"],
  ["multimodal_nao_desagregado", "Multimodal sem divisão"], ["infraestrutura_compartilhada_indeterminada", "Infraestrutura compartilhada"],
  ["nenhum_identificado", "Nenhum identificado"],
] as const;
const fieldClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const buttonClass = "rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50";

function isCatalog(value: unknown): value is Catalog {
  if (!value || typeof value !== "object") return false;
  const c = value as Catalog;
  return !!c.metadata && typeof c.metadata === "object" && Array.isArray(c.fontes) && Array.isArray(c.classificacoes) &&
    new Set(c.classificacoes.map((item) => item?.id)).size === c.classificacoes.length && c.classificacoes.every((item) =>
    !!item && typeof item.id === "string" && (item.ente === "recife" || item.ente === "pernambuco") && Number.isInteger(item.exercicio) &&
    typeof item.nivel === "string" && typeof item.programa_codigo === "string" && typeof item.acao_codigo === "string" &&
    typeof item.acao_nome_original === "string" && Array.isArray(item.modos_propostos) &&
    item.modos_propostos.every((mode) => typeof mode === "string") && typeof item.inclusao_proposta === "string");
}

function safeUrl(url: string | undefined) {
  try { const parsed = new URL(url ?? ""); return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : undefined; } catch { return undefined; }
}

function ConfiguracaoOrcamento() {
  const [data, setData] = useState<Catalog>(INITIAL);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("todos");
  const [year, setYear] = useState("todos");
  const [adding, setAdding] = useState(false);
  const [sharedLoaded, setSharedLoaded] = useState(false);
  const [sharedId, setSharedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState("");
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState({ ente: "recife", exercicio: "2026", programa: "", acao: "", nome: "", subacao: "", orgao: "" });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (!isCatalog(parsed)) throw new Error("Formato inválido");
        setData(parsed);
      }
    } catch { setMessage("Não foi possível carregar a configuração local. O catálogo original está sendo exibido; seus dados anteriores não foram apagados."); }
    setReady(true);
  }, []);

  const items = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return data.classificacoes.filter((item) => (entity === "todos" || item.ente === entity) &&
      (year === "todos" || String(item.exercicio) === year) &&
      (!term || [item.acao_codigo, item.acao_nome_original, item.subacao_codigo, item.subacao_nome_original, item.programa_codigo].some((value) => value?.toLocaleLowerCase("pt-BR").includes(term))));
  }, [data, entity, year, search]);
  const years = [...new Set(data.classificacoes.map((item) => item.exercicio))].sort((a, b) => b - a);

  function update(id: string, patch: Partial<Item>) {
    setData((previous) => ({ ...previous, classificacoes: previous.classificacoes.map((item) => item.id === id ? { ...item, proposta_original: item.proposta_original ?? { inclusao: item.inclusao_proposta, modos: item.modos_propostos }, ...patch, status_revisao: "configuracao_local_nao_verificada" } : item) }));
    setDirty(true);
    setMessage("");
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); setDirty(false); setMessage("Configuração salva neste navegador."); }
    catch { setMessage("Não foi possível salvar neste navegador. Exporte o JSON para não perder as alterações."); }
  }
  async function loadShared() {
    if (dirty && !window.confirm("Carregar o catálogo compartilhado e substituir as alterações ainda não salvas?")) return;
    setBusy(true);
    try {
      const result = await loadSharedBudgetCatalog();
      if (result && isCatalog(result.catalog)) {
        setData(result.catalog); setDirty(false); setSharedId(result.id);
        setMessage(`Catálogo compartilhado versão ${result.id} carregado. Seu rascunho salvo neste navegador não foi apagado.`);
      } else if (!result) {
        setSharedId(null); setMessage("Ainda não há catálogo compartilhado. Você pode publicar o catálogo atual.");
      } else throw new Error("Formato inválido");
      setSharedLoaded(true);
    } catch { setSharedLoaded(false); setMessage("Não foi possível carregar o catálogo compartilhado. Confira a conexão e as migrations do banco."); }
    finally { setBusy(false); }
  }
  async function saveShared() {
    if (!sharedLoaded || !editor.trim() || !key) { setMessage("Carregue a versão compartilhada e informe responsável e chave."); return; }
    setBusy(true);
    try {
      const result = await saveSharedBudgetCatalog({ data: { catalog: data, expectedId: sharedId, editor: editor.trim(), key } });
      if (!result.ok) { setMessage("Outra pessoa publicou uma versão mais recente. Exporte seu rascunho antes de carregar a nova versão."); setSharedLoaded(false); }
      else { setSharedId(result.id); setMessage(`Versão compartilhada ${result.id} publicada como experimental. O rascunho local permanece separado.`); }
    } catch { setMessage("Não foi possível publicar: confira a chave, os campos e a configuração do banco."); }
    finally { setKey(""); setBusy(false); }
  }
  function exportData() {
    const file = new Blob([JSON.stringify({ ...data, metadata: { ...data.metadata, configuracao_exportada_em: new Date().toISOString(), status: "experimental_nao_verificada" } }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a"); link.href = url; link.download = "configuracao-orcamento-mobilidade.json"; link.click(); URL.revokeObjectURL(url);
  }
  async function importData(file: File | undefined) {
    if (!file) return;
    if (dirty && !window.confirm("Substituir as alterações ainda não salvas?")) return;
    try {
      if (file.size > 2_000_000) throw new Error("Arquivo muito grande");
      const parsed: unknown = JSON.parse(await file.text());
      if (!isCatalog(parsed)) throw new Error("Catálogo inválido");
      setData(parsed); setDirty(true); setMessage("Arquivo carregado. Salve para manter esta configuração no navegador.");
    } catch { setMessage("Arquivo inválido: use um JSON de catálogo ou de configuração exportada."); }
  }
  function add() {
    const yearNumber = Number(draft.exercicio);
    if (!Number.isInteger(yearNumber) || yearNumber < 1900 || yearNumber > 2100 || !draft.programa.trim() || !draft.acao.trim() || !draft.nome.trim()) {
      setMessage("Informe ano, código do programa, código e nome da ação."); return;
    }
    const item: Item = {
      id: `local-${crypto.randomUUID()}`, ente: draft.ente, exercicio: yearNumber, nivel: draft.subacao.trim() ? "subacao" : "acao",
      programa_codigo: draft.programa.trim(), acao_codigo: draft.acao.trim(), acao_nome_original: draft.nome.trim(),
      subacao_codigo: draft.subacao.trim() || null, subacao_nome_original: null, orgao_codigo: draft.orgao.trim() || null,
      inclusao_proposta: "pendente", modos_propostos: ["indeterminado"], status_revisao: "configuracao_local_nao_verificada",
      justificativa_configuracao: "", limites: "Registro manual de teste, sem vínculo financeiro ou evidência verificada.",
    };
    setData((previous) => ({ ...previous, classificacoes: [...previous.classificacoes, item] }));
    setDirty(true); setAdding(false); setMessage("Ação adicionada como pendente. Salve a configuração neste navegador.");
    setDraft({ ente: "recife", exercicio: "2026", programa: "", acao: "", nome: "", subacao: "", orgao: "" });
  }

  return <>
    <AdminTopbar title="Configuração do orçamento" description="Escolha quais ações entram no recorte e a que modo se referem." />
    <div className="flex-1 space-y-5 px-4 py-6 sm:px-6">
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Teste experimental:</strong> catálogo parcial gerado por IA e não verificado. As alterações são um rascunho local até publicar uma versão compartilhada. Não alteram os dados oficiais nem tornam valores conciliados.
        <p className="mt-2">O catálogo inicial contém uma amostra do Recife; não há ações estaduais classificadas. Uma subação não recebe automaticamente o valor de sua ação.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className={buttonClass} onClick={save} disabled={!ready || !dirty}>Salvar neste navegador</button>
        <button className={buttonClass} onClick={exportData} disabled={!ready}>Exportar JSON</button>
        <label className={`${buttonClass} cursor-pointer`}>Importar JSON<input className="sr-only" type="file" accept=".json,application/json" disabled={!ready} onChange={(e) => { void importData(e.target.files?.[0]); e.target.value = ""; }} /></label>
        <button className={buttonClass} onClick={() => setAdding(!adding)} disabled={!ready}>{adding ? "Cancelar" : "Adicionar ação"}</button>
        {dirty && <span className="text-sm text-amber-700">Alterações ainda não salvas</span>}
      </div>
      {message && <p role="status" className="text-sm text-foreground">{message}</p>}
      <section className="space-y-3 rounded-lg border bg-card p-4" aria-label="Configuração compartilhada">
        <h2 className="font-semibold">Compartilhar configuração</h2>
        <p className="text-sm text-muted-foreground">Carregue a última versão antes de publicar. A chave de edição é configurada no servidor e não é salva neste navegador. O nome informado é declaratório, não uma identidade verificada.</p>
        <div className="flex flex-wrap items-end gap-3">
          <button className={buttonClass} disabled={!ready || busy} onClick={() => void loadShared()}>Carregar versão compartilhada</button>
          <label className="space-y-1 text-sm">Responsável<input className={fieldClass} value={editor} onChange={(e) => setEditor(e.target.value)} autoComplete="name" /></label>
          <label className="space-y-1 text-sm">Chave de edição<input className={fieldClass} type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" /></label>
          <button className={buttonClass} disabled={!sharedLoaded || busy} onClick={() => void saveShared()}>Publicar configuração</button>
        </div>
        <p className="text-xs text-muted-foreground">{sharedLoaded ? sharedId === null ? "Primeira publicação" : `Versão carregada: ${sharedId}` : "Nenhuma versão compartilhada carregada"}</p>
      </section>
      {adding && <section className="space-y-3 rounded-lg border bg-card p-4" aria-label="Adicionar ação">
        <h2 className="font-semibold">Adicionar ação ou subação</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-sm">Ente<select className={fieldClass} value={draft.ente} onChange={(e) => setDraft({ ...draft, ente: e.target.value })}><option value="recife">Recife</option><option value="pernambuco">Pernambuco</option></select></label>
          <label className="space-y-1 text-sm">Exercício<input className={fieldClass} type="number" min="1900" max="2100" value={draft.exercicio} onChange={(e) => setDraft({ ...draft, exercicio: e.target.value })} /></label>
          <label className="space-y-1 text-sm">Código do programa<input className={fieldClass} value={draft.programa} onChange={(e) => setDraft({ ...draft, programa: e.target.value })} /></label>
          <label className="space-y-1 text-sm">Código da ação<input className={fieldClass} value={draft.acao} onChange={(e) => setDraft({ ...draft, acao: e.target.value })} /></label>
          <label className="space-y-1 text-sm">Nome da ação<input className={fieldClass} value={draft.nome} onChange={(e) => setDraft({ ...draft, nome: e.target.value })} /></label>
          <label className="space-y-1 text-sm">Código da subação (opcional)<input className={fieldClass} value={draft.subacao} onChange={(e) => setDraft({ ...draft, subacao: e.target.value })} /></label>
          <label className="space-y-1 text-sm">Código do órgão (opcional)<input className={fieldClass} value={draft.orgao} onChange={(e) => setDraft({ ...draft, orgao: e.target.value })} /></label>
        </div>
        <button className={buttonClass} onClick={add}>Adicionar como pendente</button>
      </section>}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm">Buscar ação<input className={fieldClass} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nome ou código" /></label>
        <label className="space-y-1 text-sm">Ente<select className={fieldClass} value={entity} onChange={(e) => setEntity(e.target.value)}><option value="todos">Todos</option><option value="recife">Recife</option><option value="pernambuco">Pernambuco</option></select></label>
        <label className="space-y-1 text-sm">Ano<select className={fieldClass} value={year} onChange={(e) => setYear(e.target.value)}><option value="todos">Todos</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
      </div>
      <p className="text-sm text-muted-foreground">{items.length} de {data.classificacoes.length} registros · ações e subações são mostradas separadamente, sem atribuição de valores.</p>
      <div className="space-y-3">{items.map((item) => <section key={item.id} className="rounded-lg border bg-card p-4">
        <h2 className="font-semibold">{item.subacao_codigo ? `${item.subacao_codigo} · ${item.subacao_nome_original ?? "Subação"}` : `${item.acao_codigo} · ${item.acao_nome_original}`}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{item.ente === "recife" ? "Recife" : "Pernambuco"} · {item.exercicio} · programa {item.programa_codigo} · ação {item.acao_codigo}{item.orgao_codigo ? ` · órgão ${item.orgao_codigo}` : " · órgão não informado"} · {item.nivel === "subacao" ? "subação" : "ação"} · validação humana: {item.status_validacao_humana ?? "pendente"}{item.revisor ? ` (${item.revisor}${item.data_revisao ? `, ${item.data_revisao}` : ""})` : ""}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Considerar para mobilidade<select className={fieldClass} value={item.inclusao_proposta} onChange={(e) => update(item.id, { inclusao_proposta: e.target.value })}>{INCLUSION.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="space-y-1 text-sm">Modo proposto<select className={fieldClass} value={item.modos_propostos.length === 1 ? item.modos_propostos[0] : "multimodal_nao_desagregado"} onChange={(e) => update(item.id, { modos_propostos: [e.target.value] })}>{MODES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Validação humana<select className={fieldClass} value={item.status_validacao_humana ?? "pendente"} onChange={(e) => {
            const status = e.target.value as Item["status_validacao_humana"];
            // Aprovar ou rejeitar registra o responsável informado e a data; voltar a pendente não apaga a nota.
            update(item.id, status === "pendente" ? { status_validacao_humana: status } : {
              status_validacao_humana: status,
              revisor: editor.trim() || item.revisor || "não informado",
              data_revisao: new Date().toISOString().slice(0, 10),
            });
          }}><option value="pendente">Pendente</option><option value="aprovada">Aprovada</option><option value="rejeitada">Rejeitada</option></select></label>
          <p className="self-end text-xs text-muted-foreground">A validação é declaratória: registra quem informou e a nota. Preencha o campo “Responsável” antes de aprovar ou rejeitar.</p>
        </div>
        <label className="mt-3 block space-y-1 text-sm">Nota da validação<textarea className={fieldClass} rows={2} value={item.nota_validacao ?? ""} onChange={(e) => update(item.id, { nota_validacao: e.target.value })} placeholder="Por que esta classificação foi aprovada, corrigida ou rejeitada?" /></label>
        <label className="mt-3 block space-y-1 text-sm">Justificativa da configuração<textarea className={fieldClass} rows={2} value={item.justificativa_configuracao ?? ""} onChange={(e) => update(item.id, { justificativa_configuracao: e.target.value })} placeholder="Por que esta ação foi classificada assim?" /></label>
        <label className="mt-3 block space-y-1 text-sm">Link da evidência da configuração (opcional)<input className={fieldClass} type="url" value={item.evidencia_configuracao_url ?? ""} onChange={(e) => update(item.id, { evidencia_configuracao_url: e.target.value })} placeholder="https://..." /></label>
        <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Proposta original e evidência</summary>
          {item.proposta_original && <p className="mt-2 text-muted-foreground">Proposta antes da edição: {item.proposta_original.inclusao} · {item.proposta_original.modos.join(", ")}.</p>}
          <p className="mt-2">{item.justificativa_ia ?? "Sem justificativa original."}</p>
          {safeUrl(item.evidencia?.url) && <p className="mt-2"><a className="underline" href={safeUrl(item.evidencia?.url)} target="_blank" rel="noreferrer">Fonte indicada</a>{item.evidencia?.localizador ? ` · ${item.evidencia.localizador}` : ""}</p>}
          {item.evidencia?.trecho_curto && <p className="mt-2 text-muted-foreground">“{item.evidencia.trecho_curto}”</p>}
          {item.limites && <p className="mt-2 text-muted-foreground">{item.limites}</p>}
          <p className="mt-2 text-muted-foreground">Situação: {item.status_revisao === "ia_nao_verificada" ? "proposta por IA, não verificada" : "configuração local, não verificada"}.</p>
        </details>
      </section>)}</div>
      {!items.length && <p className="rounded-lg border p-6 text-sm text-muted-foreground">Nenhum registro neste recorte. Você pode adicionar uma ação manualmente.</p>}
    </div>
  </>;
}
