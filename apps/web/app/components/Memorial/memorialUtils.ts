import type { Vitima } from "~/queries/dados.memorial";

// Formata a data da vítima para exibição, conforme a precisão declarada
// na pesquisa (dia, mês, ano, período ou não identificada).
export function formatarData(v: Vitima): string {
  if (!v.dataTexto || v.dataPrecisao === "desconhecida") {
    return "Data não identificada";
  }
  const partes = (v.dataSort ?? "").split("-");
  switch (v.dataPrecisao) {
    case "dia":
      return `${partes[2]}/${partes[1]}/${partes[0]}`;
    case "mes":
      return `${partes[1]}/${partes[0]}`;
    case "periodo": {
      const fim = (v.dataFim ?? "").split("-");
      const inicio = v.dataSort!.split("-");
      const fimFmt = fim.length > 1
        ? (fim.length === 3 ? `${fim[2]}/${fim[1]}/${fim[0]}` : `${fim[1]}/${fim[0]}`)
        : fim[0];
      return `${inicio[1]}/${inicio[0]} a ${fimFmt}`;
    }
    default:
      return partes[0];
  }
}

// Nome de exibição: nome + apelido, ou rótulo de vítima não identificada.
export function nomeExibicao(v: Vitima): string {
  if (v.identificado) return v.nome;
  return v.referencia ? `${v.nome} — ${v.referencia}` : v.nome;
}

export function idadeExibicao(v: Vitima): string {
  if (v.idade === null || v.idade === undefined) {
    return v.idadeTexto ?? "idade não identificada";
  }
  return `${v.idade} anos`;
}

export const SITUACAO_BICICLETA_LABEL: Record<string, string> = {
  "instalada": "Instalada",
  "instalada-retirada": "Instalada (retirada depois)",
  "instalada-questionada": "Instalada (permanência questionada)",
  "relatada": "Instalação relatada",
  "possivel": "Possível",
  "proposta": "Proposta",
  "outra": "Outra situação",
};

export function temBicicletaBrancaInstalada(v: Vitima): boolean {
  const t = v.bicicletaBranca?.situacaoTipo;
  return t === "instalada" || t === "instalada-retirada" || t === "instalada-questionada";
}
