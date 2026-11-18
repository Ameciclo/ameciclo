import React, { useMemo, useState } from "react";
import Table from "~/components/Commom/Table/Table";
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

// Tabela com todas as vítimas registradas na pesquisa histórica.
export function MemorialTable({ vitimas, onSelect }: MemorialTableProps) {
  const [showFilters, setShowFilters] = useState(false);

  const data = useMemo(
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
        dataSort: v.dataSort,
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
    () => [
      {
        Header: "Nome",
        accessor: "nome",
        Cell: ({ row }: any) => (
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
        Filter: (props: any) => <ColumnFilter {...props} placeholder="Buscar por nome" />,
      },
      {
        Header: "Idade",
        accessor: "idade",
        Cell: ({ value }: any) =>
          value !== null && value !== undefined ? (
            <span className="tabular-nums">{value}</span>
          ) : (
            <span className="text-gray-400">—</span>
          ),
        disableFilters: true,
      },
      {
        Header: "Data",
        accessor: "dataSort",
        Cell: ({ row }: any) => (
          <span className="tabular-nums">
            {row.original.data}
            {row.original.dataQualificador ? (
              <span className="block text-xs italic text-gray-400">
                {row.original.dataQualificador}
              </span>
            ) : null}
          </span>
        ),
        Filter: (props: any) => <ColumnFilter {...props} placeholder="Ex.: 2024" />,
      },
      {
        Header: "Local",
        accessor: "local",
        Cell: ({ value }: any) => <span className="text-sm">{value}</span>,
        Filter: (props: any) => <ColumnFilter {...props} placeholder="Buscar por local" />,
      },
      {
        Header: "Município",
        accessor: "municipio",
        Filter: SelectColumnFilter,
      },
      {
        Header: "Bicicleta branca",
        accessor: "bicicletaBranca",
        Cell: ({ value }: any) =>
          value === "Não" ? (
            <span className="text-gray-400">—</span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800">
              <img src="/icons/dados/memorial.svg" alt="" aria-hidden="true" className="w-3.5 h-3.5" />
              {value}
            </span>
          ),
        Filter: SelectColumnFilter,
      },
    ],
    [onSelect]
  );

  return (
    <Table
      title="Todas as vítimas registradas"
      subtitle="Registro documental da pesquisa histórica — inclui casos com identidade ou data incompletas, ainda em verificação."
      data={data}
      columns={columns}
      showFilters={showFilters}
      setShowFilters={setShowFilters}
    />
  );
}
