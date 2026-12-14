import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Inbox, Paperclip } from "lucide-react";
import { useState } from "react";
import { Badge } from "@ameciclo/ui/components/badge";
import { Button } from "@ameciclo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@ameciclo/ui/components/card";
import { Textarea } from "@ameciclo/ui/components/textarea";
import {
  MEMORIAL_STATUS_LABEL,
  MEMORIAL_TIPO_LABEL,
  type MemorialContribuicaoStatus,
} from "@ameciclo/db/memorial-model";
import type { MemorialContribuicaoRow } from "@ameciclo/db/memorial-read";
import { AdminTopbar } from "~/components/AdminTopbar";
import {
  atualizarContribuicaoFn,
  contribuicoesQueryOptions,
} from "~/queries/memorial";

type Filtro = MemorialContribuicaoStatus | "todas";

export const Route = createFileRoute("/memorial/contribuicoes/")({
  validateSearch: (search: Record<string, unknown>): { status?: Filtro } => ({
    status: typeof search.status === "string" ? (search.status as Filtro) : undefined,
  }),
  loaderDeps: ({ search }) => ({ status: search.status }),
  loader: ({ context: { queryClient }, deps }) =>
    queryClient.ensureQueryData(
      contribuicoesQueryOptions(deps.status === "todas" ? undefined : deps.status),
    ),
  component: ContribuicoesPage,
});

const FILTROS: { valor: Filtro; label: string }[] = [
  { valor: "todas", label: "Todas" },
  { valor: "pendente", label: "Pendentes" },
  { valor: "em-analise", label: "Em análise" },
  { valor: "aprovada", label: "Aprovadas" },
  { valor: "rejeitada", label: "Rejeitadas" },
];

const statusTone: Record<MemorialContribuicaoStatus, string> = {
  pendente: "bg-amber-100 text-amber-900",
  "em-analise": "bg-sky-100 text-sky-900",
  aprovada: "bg-emerald-100 text-emerald-900",
  rejeitada: "bg-rose-100 text-rose-900",
};

function dataHora(valor: Date | string) {
  const data = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(data.getTime()) ? "—" : data.toLocaleString("pt-BR");
}

function ContribuicoesPage() {
  const { status } = Route.useSearch();
  const filtro: Filtro = status ?? "todas";
  const { data } = useSuspenseQuery(
    contribuicoesQueryOptions(filtro === "todas" ? undefined : filtro),
  );

  return (
    <>
      <AdminTopbar
        title="Contribuições do memorial"
        description="Histórias, biografias, fotos e correções enviadas pelo público. Revise antes de incorporar ao documento."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/memorial">
              <ArrowLeft className="size-4" /> Memorial
            </Link>
          </Button>
        }
      />
      <div className="flex-1 space-y-6 px-6 py-6">
        <div className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <Button
              key={f.valor}
              asChild
              size="sm"
              variant={filtro === f.valor ? "default" : "outline"}
            >
              <Link to="/memorial/contribuicoes" search={{ status: f.valor }}>
                {f.label}
              </Link>
            </Button>
          ))}
        </div>

        {data.length === 0 ? (
          <Card>
            <CardContent className="flex items-center gap-3 py-10 text-sm text-muted-foreground">
              <Inbox className="size-5" />
              Nenhuma contribuição {filtro === "todas" ? "recebida" : `com status “${MEMORIAL_STATUS_LABEL[filtro]}”`} ainda.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {data.map((contribuicao) => (
              <ContribuicaoCard key={contribuicao.id} contribuicao={contribuicao} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function ContribuicaoCard({ contribuicao }: { contribuicao: MemorialContribuicaoRow }) {
  const queryClient = useQueryClient();
  const [nota, setNota] = useState(contribuicao.notaInterna ?? "");
  const [mensagem, setMensagem] = useState<string | null>(null);

  const atualizar = useMutation({
    mutationFn: (status: MemorialContribuicaoStatus) =>
      atualizarContribuicaoFn({ data: { id: contribuicao.id, status, notaInterna: nota || undefined } }),
    onSuccess: async () => {
      setMensagem("Status atualizado.");
      await queryClient.invalidateQueries({ queryKey: ["memorial", "contribuicoes"] });
      await queryClient.invalidateQueries({ queryKey: ["memorial", "admin"] });
    },
  });

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            <Badge variant="secondary">{MEMORIAL_TIPO_LABEL[contribuicao.tipo as keyof typeof MEMORIAL_TIPO_LABEL] ?? contribuicao.tipo}</Badge>
            <Badge
              variant="outline"
              className={`border-transparent ${statusTone[contribuicao.status as MemorialContribuicaoStatus] ?? "bg-muted"}`}
            >
              {MEMORIAL_STATUS_LABEL[contribuicao.status as MemorialContribuicaoStatus] ?? contribuicao.status}
            </Badge>
            {contribuicao.alvoId && (
              <span className="text-sm font-normal text-muted-foreground">
                {contribuicao.alvoId}
                {contribuicao.alvoNome ? ` · ${contribuicao.alvoNome}` : ""}
              </span>
            )}
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            {dataHora(contribuicao.createdAt)} · {contribuicao.autorNome} ·{" "}
            <a href={`mailto:${contribuicao.autorEmail}`} className="underline underline-offset-2">
              {contribuicao.autorEmail}
            </a>
            {contribuicao.autorTelefone ? ` · ${contribuicao.autorTelefone}` : ""}
            {contribuicao.relacao ? ` · ${contribuicao.relacao}` : ""}
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="whitespace-pre-wrap text-sm">{contribuicao.mensagem}</p>

        {contribuicao.fontes.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Fontes</p>
            <ul className="space-y-1 text-sm">
              {contribuicao.fontes.map((fonte, i) => (
                <li key={i}>
                  <a href={fonte} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ameciclo underline-offset-2 hover:underline">
                    <ExternalLink className="size-3.5" /> {fonte}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        {contribuicao.fotos.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Fotos (links)</p>
            <ul className="space-y-1 text-sm">
              {contribuicao.fotos.map((foto, i) => (
                <li key={i}>
                  <a href={foto} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ameciclo underline-offset-2 hover:underline">
                    <ExternalLink className="size-3.5" /> {foto}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        {contribuicao.anexos.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Arquivos enviados</p>
            <div className="flex flex-wrap gap-3">
              {contribuicao.anexos.map((anexo, i) => (
                <a
                  key={i}
                  href={anexo.dados}
                  download={anexo.nome}
                  className="group flex w-32 flex-col gap-1 rounded-md border p-2 text-xs hover:border-ameciclo"
                >
                  {anexo.tipo.startsWith("image/") ? (
                    <img src={anexo.dados} alt={anexo.nome} className="h-20 w-full rounded object-cover" />
                  ) : (
                    <span className="flex h-20 items-center justify-center rounded bg-muted">
                      <Paperclip className="size-5 text-muted-foreground" />
                    </span>
                  )}
                  <span className="truncate" title={anexo.nome}>{anexo.nome}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nota interna</p>
          <Textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Anotações da revisão (não aparecem no site)" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={atualizar.isPending} onClick={() => atualizar.mutate("em-analise")}>
            Em análise
          </Button>
          <Button size="sm" disabled={atualizar.isPending} onClick={() => atualizar.mutate("aprovada")}>
            Aprovar
          </Button>
          <Button size="sm" variant="outline" className="text-destructive" disabled={atualizar.isPending} onClick={() => atualizar.mutate("rejeitada")}>
            Rejeitar
          </Button>
          {mensagem && <span className="text-sm text-muted-foreground">{mensagem}</span>}
        </div>
      </CardContent>
    </Card>
  );
}
