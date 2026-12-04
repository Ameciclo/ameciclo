import { z } from "zod";

// Unknown or malformed parameters must not prevent a shared URL from opening.
export const budgetSearchSchema = z.object({
  ente: z.enum(["recife", "pe"]).optional().catch(undefined),
  ano: z.number().int().min(1900).max(2100).optional().catch(undefined),
  etapa: z.enum(["inicial", "atualizada", "empenhado", "liquidado", "pago"]).optional().catch(undefined),
  modo: z.enum(["bicicleta", "pedestre", "onibus", "transporte_coletivo", "trilhos", "automovel", "motocicleta", "mobilidade_ativa_sem_divisao", "multimodal_nao_desagregado", "infraestrutura_compartilhada_indeterminada", "nenhum_identificado", "indeterminado"]).optional().catch(undefined),
  status: z.enum(["incluída", "pendente", "fora_do_escopo"]).optional().catch(undefined),
  busca: z.string().max(200).optional().catch(undefined),
  orgao: z.string().max(200).optional().catch(undefined),
  programa: z.string().max(100).optional().catch(undefined),
  nivel: z.enum(["acao", "subacao"]).optional().catch(undefined),
  revisao: z.enum(["ia_nao_verificada", "outras"]).optional().catch(undefined),
  validacao: z.enum(["pendente", "aprovada", "rejeitada"]).optional().catch(undefined),
});
