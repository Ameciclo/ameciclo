import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Bike, Save, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@ameciclo/ui/components/badge";
import { Button } from "@ameciclo/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@ameciclo/ui/components/card";
import { Input } from "@ameciclo/ui/components/input";
import { Label } from "@ameciclo/ui/components/label";
import { Textarea } from "@ameciclo/ui/components/textarea";
import {
  proximoId,
  type BicicletaBranca,
  type Vitima,
} from "@ameciclo/db/memorial-model";
import { AdminTopbar } from "~/components/AdminTopbar";
import {
  memorialAdminQueryKey,
  memorialAdminQueryOptions,
  salvarMemorialFn,
} from "~/queries/memorial";

export const Route = createFileRoute("/memorial/vitima/$id")({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(memorialAdminQueryOptions()),
  component: VitimaEditor,
});

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

const vazia = (id: string): Vitima => ({
  id,
  nome: "",
  apelido: null,
  referencia: null,
  nomeIncompleto: false,
  nomeAlternativo: null,
  identificado: true,
  idade: null,
  idadeTexto: null,
  dataTexto: null,
  dataSort: null,
  dataPrecisao: "dia",
  dataQualificador: null,
  dataFim: null,
  modo: null,
  local: "",
  municipio: "Recife",
  coordenadas: null,
  bio: null,
  nota: null,
  confianca: "alta",
  fontes: [],
  foto: null,
  fotos: [],
  bicicletaBranca: null,
});

const bicicletaVazia = (id: string): BicicletaBranca => ({
  id,
  situacaoTipo: "instalada",
  situacao: "Bicicleta branca instalada",
  local: null,
  quando: null,
  responsaveis: null,
  midia: null,
  coordenadas: null,
});

const texto = (v: string | null | undefined) => v ?? "";
const linhas = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean);
const numeroOuNulo = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
const nulo = (v: string) => (v.trim() === "" ? null : v.trim());

function VitimaEditor() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(memorialAdminQueryOptions());
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const doc = data.rascunho ?? data.publicado;
  const existente = doc?.dados.vitimas.find((v) => v.id === id);
  const novo = id === "novo";

  const inicial = useMemo<Vitima>(() => {
    if (existente) return structuredClone(existente);
    if (!doc) return vazia("C000");
    return vazia(proximoId(doc.dados, "C"));
  }, [existente, doc]);

  const [vitima, setVitima] = useState<Vitima>(inicial);
  const [publicar, setPublicar] = useState(false);
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);

  const set = <K extends keyof Vitima>(campo: K, valor: Vitima[K]) =>
    setVitima((atual) => ({ ...atual, [campo]: valor }));

  const salvar = useMutation({
    mutationFn: async () => {
      if (!doc) throw new Error("documento não carregado");
      const limpa: Vitima = {
        ...vitima,
        apelido: nulo(texto(vitima.apelido)),
        referencia: nulo(texto(vitima.referencia)),
        nomeAlternativo: nulo(texto(vitima.nomeAlternativo)),
        idadeTexto: nulo(texto(vitima.idadeTexto)),
        dataTexto: nulo(texto(vitima.dataTexto)),
        dataSort: nulo(texto(vitima.dataSort)),
        dataQualificador: nulo(texto(vitima.dataQualificador)),
        dataFim: nulo(texto(vitima.dataFim)),
        modo: nulo(texto(vitima.modo)),
        municipio: nulo(texto(vitima.municipio)),
        bio: nulo(texto(vitima.bio)),
        nota: nulo(texto(vitima.nota)),
        foto: nulo(texto(vitima.foto)),
      };
      const vitimas = novo
        ? [...doc.dados.vitimas, limpa]
        : doc.dados.vitimas.map((v) => (v.id === limpa.id ? limpa : v));
      return salvarMemorialFn({
        data: {
          dados: { ...doc.dados, vitimas },
          publicar,
          versaoEsperada: data.rascunho?.versao ?? 0,
        },
      });
    },
    onSuccess: async (resultado) => {
      if (resultado.ok) {
        setMensagem({ ok: true, texto: publicar ? "Salvo e publicado." : "Rascunho salvo." });
        await queryClient.invalidateQueries({ queryKey: memorialAdminQueryKey });
        if (novo) navigate({ to: "/memorial" });
      } else {
        setMensagem({
          ok: false,
          texto:
            resultado.problema === "versao"
              ? "O rascunho mudou desde que você abriu. Recarregue antes de salvar."
              : `Não foi possível salvar: ${resultado.problema}`,
        });
      }
    },
    onError: (erro) => setMensagem({ ok: false, texto: erro.message }),
  });

  const excluir = useMutation({
    mutationFn: async () => {
      if (!doc) throw new Error("documento não carregado");
      const vitimas = doc.dados.vitimas.filter((v) => v.id !== vitima.id);
      return salvarMemorialFn({
        data: {
          dados: { ...doc.dados, vitimas },
          publicar: false,
          versaoEsperada: data.rascunho?.versao ?? 0,
        },
      });
    },
    onSuccess: async (resultado) => {
      if (resultado.ok) {
        await queryClient.invalidateQueries({ queryKey: memorialAdminQueryKey });
        navigate({ to: "/memorial" });
      }
    },
  });

  if (!doc) {
    return (
      <>
        <AdminTopbar title="Vítima" />
        <p className="px-6 py-6 text-sm text-muted-foreground">Nenhum documento no banco.</p>
      </>
    );
  }

  if (!novo && !existente) {
    return (
      <>
        <AdminTopbar title="Vítima não encontrada" />
        <div className="px-6 py-6">
          <Button asChild variant="outline">
            <Link to="/memorial">
              <ArrowLeft className="size-4" /> Voltar
            </Link>
          </Button>
        </div>
      </>
    );
  }

  const bicicleta = vitima.bicicletaBranca;

  return (
    <>
      <AdminTopbar
        title={novo ? "Nova vítima" : `${vitima.id} · ${vitima.nome || "sem nome"}`}
        description={
          novo
            ? `O identificador ${vitima.id} foi reservado automaticamente.`
            : "Edite os dados e salve como rascunho; publique quando estiver pronto."
        }
        actions={
          <>
            <Button asChild size="sm" variant="outline">
              <Link to="/memorial">
                <ArrowLeft className="size-4" /> Voltar
              </Link>
            </Button>
            {!novo && (
              <Button
                size="sm"
                variant="outline"
                className="text-destructive"
                disabled={excluir.isPending}
                onClick={() => {
                  if (window.confirm(`Excluir ${vitima.id} do documento?`)) excluir.mutate();
                }}
              >
                <Trash2 className="size-4" /> Excluir
              </Button>
            )}
            <Button size="sm" disabled={salvar.isPending} onClick={() => salvar.mutate()}>
              <Save className="size-4" /> {salvar.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </>
        }
      />

      <div className="flex-1 space-y-6 px-6 py-6">
        {mensagem && (
          <p
            className={
              mensagem.ok
                ? "rounded-md border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
                : "rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            }
          >
            {mensagem.texto}
          </p>
        )}

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Identificação</CardTitle>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={publicar} onChange={(e) => setPublicar(e.target.checked)} />
              Publicar no site ao salvar
            </label>
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1">
              <Label>ID</Label>
              <Input value={vitima.id} readOnly className="font-mono" />
            </div>
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input value={vitima.nome} onChange={(e) => set("nome", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Apelido</Label>
              <Input value={texto(vitima.apelido)} onChange={(e) => set("apelido", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Referência (para não identificados)</Label>
              <Input value={texto(vitima.referencia)} onChange={(e) => set("referencia", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Nome alternativo</Label>
              <Input value={texto(vitima.nomeAlternativo)} onChange={(e) => set("nomeAlternativo", e.target.value)} />
            </div>
            <div className="flex items-end gap-6 pb-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vitima.identificado} onChange={(e) => set("identificado", e.target.checked)} />
                Identificado
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vitima.nomeIncompleto} onChange={(e) => set("nomeIncompleto", e.target.checked)} />
                Nome incompleto
              </label>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Data, idade e local</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-1">
              <Label>Data (texto da pesquisa)</Label>
              <Input value={texto(vitima.dataTexto)} onChange={(e) => set("dataTexto", e.target.value)} placeholder="2024-08-12 (provável)" />
            </div>
            <div className="space-y-1">
              <Label>Data para ordenação</Label>
              <Input type="date" value={texto(vitima.dataSort).slice(0, 10)} onChange={(e) => set("dataSort", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Precisão da data</Label>
              <select className={selectClass} value={vitima.dataPrecisao} onChange={(e) => set("dataPrecisao", e.target.value as Vitima["dataPrecisao"])}>
                {["dia", "mes", "ano", "periodo", "desconhecida"].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Qualificador da data</Label>
              <Input value={texto(vitima.dataQualificador)} onChange={(e) => set("dataQualificador", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Idade (anos)</Label>
              <Input type="number" value={vitima.idade ?? ""} onChange={(e) => set("idade", numeroOuNulo(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label>Idade (texto)</Label>
              <Input value={texto(vitima.idadeTexto)} onChange={(e) => set("idadeTexto", e.target.value)} placeholder="cerca de 40" />
            </div>
            <div className="space-y-1">
              <Label>Local</Label>
              <Input value={vitima.local} onChange={(e) => set("local", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Município</Label>
              <Input value={texto(vitima.municipio)} onChange={(e) => set("municipio", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Modo</Label>
              <Input value={texto(vitima.modo)} onChange={(e) => set("modo", e.target.value)} placeholder="bicicleta" />
            </div>
            <div className="space-y-1">
              <Label>Latitude</Label>
              <Input value={vitima.coordenadas?.lat ?? ""} onChange={(e) => set("coordenadas", e.target.value.trim() === "" ? null : { lat: Number(e.target.value.replace(",", ".")), lon: vitima.coordenadas?.lon ?? 0 })} />
            </div>
            <div className="space-y-1">
              <Label>Longitude</Label>
              <Input value={vitima.coordenadas?.lon ?? ""} onChange={(e) => set("coordenadas", e.target.value.trim() === "" ? null : { lat: vitima.coordenadas?.lat ?? 0, lon: Number(e.target.value.replace(",", ".")) })} />
            </div>
            <div className="space-y-1">
              <Label>Confiança</Label>
              <select className={selectClass} value={vitima.confianca} onChange={(e) => set("confianca", e.target.value as Vitima["confianca"])}>
                {["alta", "média", "baixa"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">História e fontes</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="space-y-1">
              <Label>Biografia / história</Label>
              <Textarea rows={6} value={texto(vitima.bio)} onChange={(e) => set("bio", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Observação (aparece no site)</Label>
              <Textarea rows={2} value={texto(vitima.nota)} onChange={(e) => set("nota", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Fontes (uma por linha)</Label>
              <Textarea rows={3} value={vitima.fontes.join("\n")} onChange={(e) => set("fontes", linhas(e.target.value))} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Fotos</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="space-y-1">
              <Label>Retrato (caminho ou URL)</Label>
              <Input value={texto(vitima.foto)} onChange={(e) => set("foto", e.target.value)} placeholder="/images/memorial/retratos/C041.webp" />
            </div>
            <div className="space-y-1">
              <Label>Fotos de contexto (uma por linha)</Label>
              <Textarea rows={3} value={vitima.fotos.join("\n")} onChange={(e) => set("fotos", linhas(e.target.value))} />
            </div>
          </CardContent>
        </Card>

        <Card id="bicicleta">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Bike className="size-4" /> Bicicleta branca
            </CardTitle>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(bicicleta)}
                onChange={(e) =>
                  set("bicicletaBranca", e.target.checked ? bicicletaVazia(proximoId(doc.dados, "GB")) : null)
                }
              />
              Esta vítima tem bicicleta branca
            </label>
          </CardHeader>
          {bicicleta && (
            <CardContent className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-1">
                <Label>ID</Label>
                <Input value={bicicleta.id} onChange={(e) => set("bicicletaBranca", { ...bicicleta, id: e.target.value })} className="font-mono" />
              </div>
              <div className="space-y-1">
                <Label>Situação (tipo)</Label>
                <select
                  className={selectClass}
                  value={bicicleta.situacaoTipo}
                  onChange={(e) => set("bicicletaBranca", { ...bicicleta, situacaoTipo: e.target.value as BicicletaBranca["situacaoTipo"] })}
                >
                  {["instalada", "instalada-retirada", "instalada-questionada", "relatada", "possivel", "proposta", "outra"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Situação (descrição)</Label>
                <Input value={bicicleta.situacao} onChange={(e) => set("bicicletaBranca", { ...bicicleta, situacao: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Local</Label>
                <Input value={texto(bicicleta.local)} onChange={(e) => set("bicicletaBranca", { ...bicicleta, local: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Quando</Label>
                <Input value={texto(bicicleta.quando)} onChange={(e) => set("bicicletaBranca", { ...bicicleta, quando: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Responsáveis</Label>
                <Input value={texto(bicicleta.responsaveis)} onChange={(e) => set("bicicletaBranca", { ...bicicleta, responsaveis: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Mídia</Label>
                <Input value={texto(bicicleta.midia)} onChange={(e) => set("bicicletaBranca", { ...bicicleta, midia: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Latitude</Label>
                <Input value={bicicleta.coordenadas?.lat ?? ""} onChange={(e) => set("bicicletaBranca", { ...bicicleta, coordenadas: e.target.value.trim() === "" ? null : { lat: Number(e.target.value.replace(",", ".")), lon: bicicleta.coordenadas?.lon ?? 0 } })} />
              </div>
              <div className="space-y-1">
                <Label>Longitude</Label>
                <Input value={bicicleta.coordenadas?.lon ?? ""} onChange={(e) => set("bicicletaBranca", { ...bicicleta, coordenadas: e.target.value.trim() === "" ? null : { lat: bicicleta.coordenadas?.lat ?? 0, lon: Number(e.target.value.replace(",", ".")) } })} />
              </div>
            </CardContent>
          )}
        </Card>

        <div className="flex items-center gap-3 pb-10">
          <Button disabled={salvar.isPending} onClick={() => salvar.mutate()}>
            <Save className="size-4" /> {salvar.isPending ? "Salvando..." : "Salvar"}
          </Button>
          {vitima.foto ? <Badge variant="secondary">com retrato</Badge> : <Badge variant="outline">sem retrato</Badge>}
        </div>
      </div>
    </>
  );
}
