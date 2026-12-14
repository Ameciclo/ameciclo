import { createServerFn } from "@tanstack/react-start";
import {
  MemorialContribuicaoInputSchema,
  type MemorialContribuicaoInput,
} from "@ameciclo/db/memorial-model";

// Contribuições enviadas pelo público. Ficam pendentes até a revisão no admin.
export const enviarContribuicao = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => MemorialContribuicaoInputSchema.parse(input))
  .handler(async ({ data }): Promise<{ id: number }> => {
    const { withDb } = await import("~/lib/db.server");
    const { criarContribuicao } = await import("@ameciclo/db/memorial-write");
    const id = await withDb((db) => criarContribuicao(db, data));
    return { id };
  });

export type { MemorialContribuicaoInput };
