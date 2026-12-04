import React, { useMemo, useState } from "react";
import Table from "~/components/Commom/Table/Table";
import { tableColumnHelper } from "~/components/Commom/Table/features";
import { ColumnFilter, SelectColumnFilter } from "~/components/Commom/Table/TableFilters";
import type { Vitima } from "~/queries/dados.memorial";
import {
  formatarData,
  nomeExibicao,
  SITUACAO_BICICLETA_LABEL,
} from "./memorialUtils";

interface MemorialTableProps {
  vitimas: Vitima[];
  onSelect: (vitima: Vitima) => void;
}

type MemorialRow = {
  id: string;
  nome: string;
  apelido: string | null | undefined;
  identificado: boolean;
  idade: number | null | undefined;
  idadeTexto: string | null | undefined;
  data: string;
  dataQualificador: string | null | undefined;
  dataSort: string;
  local: string;
  municipio: string;
  bicicletaBranca: string;
  original: Vitima;
};

const columnHelper = tableColumnHelper<MemorialRow>();

// Mais recentes primeiro; clicar no cabeçalho de "Data" inverte a ordem.
const NEWEST_FIRST = [{ id: "dataSort", desc: true }];

// Tabela com todas as vítimas registradas na pesquisa histórica.
export function MemorialTable({ vitimas, onSelect }: MemorialTableProps) {
  const [showFilters, setShowFilters] = useState(false);

  const data = useMemo<MemorialRow[]>(
    () =>
      vitimas.map((v) => ({
        id: v.id,
        nome: nomeExibicao(v),
        apelido: v.apelido,
        identificado: v.identificado,
        idade: v.idade,
        idadeTexto: v.idadeTexto,
        data: formatarData(v),
        dataQualificador: v.dataQualificador,
        dataSort: v.dataSort ?? "",
        local: v.local,
        municipio: v.municipio ?? "não identificado",
        bicicletaBranca: v.bicicletaBranca
          ? (SITUACAO_BICICLETA_LABEL[v.bicicletaBranca.situacaoTipo] ?? v.bicicletaBranca.situacao)
          : "Não",
        original: v,
      })),
    [vitimas]
  );

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("nome", {
          header: "Nome",
          cell: ({ row }) => (
            <button
              className="text-ameciclo hover:underline cursor-pointer text-left"
              onClick={() => onSelect(row.original.original)}
            >
              {row.original.nome}
              {row.original.apelido ? (
                <span className="text-gray-500"> ({row.original.apelido})</span>
              ) : null}
              {!row.original.identificado ? (
                <span className="block text-xs text-gray-400">identificação pendente</span>
              ) : null}
            </button>
          ),
          meta: { Filter: (props) => <ColumnFilter {...props} placeholder="Buscar por nome" /> },
        }),
        columnHelper.accessor("idade", {
          header: "Idade",
          cell: ({ getValue }) => {
            const value = getValue();
            return value !== null && value !== undefined ? (
              <span className="tabular-nums">{value}</span>
            ) : (
              <span className="text-gray-400">—</span>
            );
          },
          enableColumnFilter: false,
        }),
        columnHelper.accessor("dataSort", {
          header: "Data",
          cell: ({ row }) => (
            <span className="tabular-nums">
              {row.original.data}
              {row.original.dataQualificador ? (
                <span className="block text-xs italic text-gray-400">
                  {row.original.dataQualificador}
                </span>
              ) : null}
            </span>
          ),
          meta: { Filter: (props) => <ColumnFilter {...props} placeholder="Ex.: 2024" /> },
        }),
        columnHelper.accessor("local", {
          header: "Local",
          cell: ({ getValue }) => <span className="text-sm">{getValue()}</span>,
          meta: { Filter: (props) => <ColumnFilter {...props} placeholder="Buscar por local" /> },
        }),
        columnHelper.accessor("municipio", {
          header: "Município",
          meta: { Filter: (props) => <SelectColumnFilter {...props} /> },
        }),
        columnHelper.accessor("bicicletaBranca", {
          header: "Bicicleta branca",
          cell: ({ getValue }) => {
            const value = getValue();
            return value === "Não" ? (
              <span className="text-gray-400">—</span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800">
                <img src="/icons/dados/memorial.svg" alt="" aria-hidden="true" className="w-3.5 h-3.5" />
                {value}
              </span>
            );
          },
          meta: { Filter: (props) => <SelectColumnFilter {...props} /> },
        }),
      ]),
    [onSelect]
  );

  return (
    <Table
      title="Todas as vítimas registradas"
      subtitle="Registro documental da pesquisa histórica — inclui casos com identidade ou data incompletas, ainda em verificação."
      data={data}
      columns={columns}
      initialSortBy={NEWEST_FIRST}
      showFilters={showFilters}
      setShowFilters={setShowFilters}
    />
  );
}
