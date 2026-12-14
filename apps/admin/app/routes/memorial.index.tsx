import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bike, FileText, ImageOff, Inbox, Plus } from "lucide-react";
import { Badge } from "@ameciclo/ui/components/badge";
import { Button } from "@ameciclo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@ameciclo/ui/components/card";
import { AdminTopbar } from "~/components/AdminTopbar";
import { DataTable, type TableColumn } from "~/components/DataTable";
import {
  contribuicoesQueryOptions,
  memorialAdminQueryKey,
  memorialAdminQueryOptions,
  salvarMemorialFn,
} from "~/queries/memorial";

export const Route = createFileRoute("/memorial/")({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(memorialAdminQueryOptions()),
      queryClient.ensureQueryData(contribuicoesQueryOptions("pendente")),
    ]),
  component: MemorialPage,
});

type VitimaRow = {
  id: string;
  nome: string;
  data: string;
  municipio: string;
  local: string;
  temRetrato: boolean;
  bicicleta: string;
};

type BicicletaRow = {
  id: string;
  situacao: string;
  local: string;
  quando: string;
  vitimaId: string;
  vitimaNome: string;
};

const dataDe = (dataTexto: string | null | undefined, dataSort: string | null | undefined) =>
  dataTexto?.split("(")[0].trim() || dataSort || "—";

function MemorialPage() {
  const { data } = useSuspenseQuery(memorialAdminQueryOptions());
  const { data: pendentes } = useSuspenseQuery(contribuicoesQueryOptions("pendente"));
  const queryClient = useQueryClient();

  const doc = data.rascunho ?? data.publicado;

  const publicar = useMutation({
    mutationFn: () =>
      salvarMemorialFn({
        data: {
          dados: doc!.dados,
          publicar: true,
          versaoEsperada: data.rascunho?.versao ?? 0,
        },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memorialAdminQueryKey }),
  });

  if (!doc) {
    return (
      <>
        <AdminTopbar title="Memorial de ciclistas" description="Nenhum documento carregado ainda." />
        <div className="px-6 py-6">
          <Card>
            <CardContent className="space-y-3 py-6 text-sm text-muted-foreground">
              <p>
                Rode <code className="rounded bg-muted px-1.5 py-0.5">pnpm --filter @ameciclo/db db:import-memorial</code>{" "}
                para carregar o documento histórico no banco. Depois disso, esta tela passa a ser a fonte do site.
              </p>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  const vitimas = doc.dados.vitimas;
  const bicicletas = vitimas.flatMap((v) =>
    v.bicicletaBranca ? [{ ...v.bicicletaBranca, vitimaId: v.id, vitimaNome: v.nome }] : [],
  );

  const vitimaRows: VitimaRow[] = vitimas.map((v) => ({
    id: v.id,
    nome: v.nome,
    data: dataDe(v.dataTexto, v.dataSort),
    municipio: v.municipio ?? "—",
    local: v.local,
    temRetrato: Boolean(v.foto),
    bicicleta: v.bicicletaBranca ? `${v.bicicletaBranca.id} · ${v.bicicletaBranca.situacao}` : "—",
  }));

  const bicicletaRows: BicicletaRow[] = bicicletas.map((b) => ({
    id: b.id,
    situacao: b.situacao,
    local: b.local ?? "—",
    quando: b.quando ?? "—",
    vitimaId: b.vitimaId,
    vitimaNome: b.vitimaNome,
  }));

  const semRetrato = vitimas.filter((v) => !v.foto).length;

  const vitimaColumns: TableColumn<VitimaRow>[] = [
    {
      accessorKey: "id",
      header: "ID",
      cell: ({ row }) => (
        <Link to="/memorial/vitima/$id" params={{ id: row.original.id }} className="font-mono text-xs underline-offset-4 hover:underline">
          {row.original.id}
        </Link>
      ),
    },
    {
      accessorKey: "nome",
      header: "Nome",
      cell: ({ row }) => (
        <Link to="/memorial/vitima/$id" params={{ id: row.original.id }} className="font-medium underline-offset-4 hover:underline">
          {row.original.nome}
        </Link>
      ),
    },
    { accessorKey: "data", header: "Data" },
    { accessorKey: "municipio", header: "Município" },
    {
      accessorKey: "temRetrato",
      header: "Retrato",
      cell: ({ row }) =>
        row.original.temRetrato ? (
          <Badge variant="secondary">sim</Badge>
        ) : (
          <Badge variant="outline">não</Badge>
        ),
    },
    { accessorKey: "bicicleta", header: "Bicicleta branca" },
  ];

  const bicicletaColumns: TableColumn<BicicletaRow>[] = [
    {
      accessorKey: "id",
      header: "ID",
      cell: ({ row }) => (
        <Link
          to="/memorial/vitima/$id"
          params={{ id: row.original.vitimaId }}
          hash="bicicleta"
          className="font-mono text-xs underline-offset-4 hover:underline"
        >
          {row.original.id}
        </Link>
      ),
    },
    { accessorKey: "situacao", header: "Situação" },
    { accessorKey: "local", header: "Local" },
    { accessorKey: "quando", header: "Quando" },
    {
      accessorKey: "vitimaNome",
      header: "Vítima",
      cell: ({ row }) => (
        <Link to="/memorial/vitima/$id" params={{ id: row.original.vitimaId }} className="underline-offset-4 hover:underline">
          {row.original.vitimaNome}
        </Link>
      ),
    },
  ];

  return (
    <>
      <AdminTopbar
        title="Memorial de ciclistas"
        description={
          data.publicado
            ? `Publicado: versão ${data.publicado.versao} · ${data.publicado.atualizadoEm.toLocaleString("pt-BR")}`
            : "Ainda sem versão publicada — o site usa o JSON empacotado."
        }
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link to="/memorial/contribuicoes">
                <Inbox className="size-4" />
                Contribuições
                {pendentes.length > 0 && (
                  <Badge className="ml-1" variant="destructive">
                    {pendentes.length}
                  </Badge>
                )}
              </Link>
            </Button>
            <Button
              size="sm"
              disabled={publicar.isPending || !data.rascunho}
              onClick={() => publicar.mutate()}
            >
              {publicar.isPending ? "Publicando..." : "Publicar rascunho"}
            </Button>
          </>
        }
      />
      <div className="flex-1 space-y-6 px-6 py-6">
        {publicar.data && !publicar.data.ok && (
          <p className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {publicar.data.problema === "versao"
              ? "O rascunho mudou desde que você abriu esta página. Recarregue antes de publicar."
              : `Não foi possível publicar: ${publicar.data.problema}`}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Vítimas</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <FileText className="size-5 text-muted-foreground" />
              <span className="text-2xl font-semibold tabular-nums">{vitimas.length}</span>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Bicicletas brancas</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <Bike className="size-5 text-muted-foreground" />
              <span className="text-2xl font-semibold tabular-nums">{bicicletas.length}</span>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Sem retrato</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <ImageOff className="size-5 text-muted-foreground" />
              <span className="text-2xl font-semibold tabular-nums">{semRetrato}</span>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Contribuições pendentes</CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <Inbox className="size-5 text-muted-foreground" />
              <span className="text-2xl font-semibold tabular-nums">{pendentes.length}</span>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Vítimas</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Rascunho versão {doc.versao}
                {data.rascunho && data.publicado && data.rascunho.versao > data.publicado.versao
                  ? " · há alterações não publicadas"
                  : ""}
              </p>
            </div>
            <Button asChild size="sm">
              <Link to="/memorial/vitima/$id" params={{ id: "novo" }}>
                <Plus className="size-4" />
                Nova vítima
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={vitimaColumns}
              data={vitimaRows}
              filterPlaceholder="Buscar por nome, local ou ID"
              initialSorting={[{ id: "id", desc: false }]}
              pageSize={20}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bicicletas brancas</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Cada bicicleta branca é editada junto da vítima homenageada.
            </p>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={bicicletaColumns}
              data={bicicletaRows}
              filterPlaceholder="Buscar por local, situação ou vítima"
              pageSize={20}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
