import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Check, FileUp, Send, X } from "lucide-react";
import type { Vitima } from "~/queries/dados.memorial";
import { enviarContribuicao } from "~/queries/memorial.contribuicoes";
import { useFocusTrap } from "~/hooks/useFocusTrap";
import { nomeExibicao } from "./memorialUtils";

type MemorialContribuirProps = {
  isOpen: boolean;
  onClose: () => void;
  vitimas: Vitima[];
  // Quando aberto a partir de uma vítima, já preenche o alvo.
  alvo?: Vitima | null;
};

type Anexo = { nome: string; tipo: string; dados: string };

const TIPOS = [
  { valor: "historia", label: "Uma história que não está no memorial" },
  { valor: "biografia", label: "Biografia ou informação sobre uma pessoa" },
  { valor: "foto", label: "Foto (retrato ou homenagem)" },
  { valor: "correcao", label: "Correção de um dado existente" },
  { valor: "bicicleta-branca", label: "Informação sobre uma bicicleta branca" },
] as const;

const inputClass =
  "w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-ameciclo focus:border-transparent";
const labelClass = "block text-sm font-medium text-gray-700 mb-1";

const MAX_ANEXO = 3 * 1024 * 1024;

function linhas(valor: string) {
  return valor
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

// Formulário público de contribuição: histórias, biografias, fotos e
// correções. Tudo entra como pendente e é revisado no painel do admin.
export default function MemorialContribuir({
  isOpen,
  onClose,
  vitimas,
  alvo,
}: MemorialContribuirProps) {
  const modalRef = useFocusTrap(isOpen);
  const [tipo, setTipo] = useState<string>("historia");
  const [alvoId, setAlvoId] = useState<string>("");
  const [autorNome, setAutorNome] = useState("");
  const [autorEmail, setAutorEmail] = useState("");
  const [autorTelefone, setAutorTelefone] = useState("");
  const [relacao, setRelacao] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [fontes, setFontes] = useState("");
  const [fotos, setFotos] = useState("");
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEnviado(false);
    setErro(null);
    setAlvoId(alvo?.id ?? "");
    if (alvo) setTipo("biografia");
  }, [isOpen, alvo]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [isOpen, onClose]);

  const enviar = useMutation({
    mutationFn: () => {
      if (autorNome.trim().length < 2) throw new Error("Informe seu nome.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(autorEmail.trim())) {
        throw new Error("Informe um e-mail válido.");
      }
      if (mensagem.trim().length < 10) {
        throw new Error("Conte um pouco mais (pelo menos 10 caracteres).");
      }
      const vitima = vitimas.find((v) => v.id === alvoId);
      return enviarContribuicao({
        data: {
          tipo: tipo as "historia",
          alvoId: alvoId || undefined,
          alvoNome: vitima ? nomeExibicao(vitima) : undefined,
          autorNome,
          autorEmail,
          autorTelefone: autorTelefone || undefined,
          relacao: relacao || undefined,
          mensagem,
          fontes: linhas(fontes),
          fotos: linhas(fotos),
          anexos,
        },
      });
    },
    onSuccess: () => {
      setEnviado(true);
      setMensagem("");
      setFontes("");
      setFotos("");
      setAnexos([]);
      if (fileRef.current) fileRef.current.value = "";
    },
    onError: (erro) => setErro(erro instanceof Error ? erro.message : "Não foi possível enviar."),
  });

  const adicionarArquivos = async (files: FileList | null) => {
    if (!files) return;
    setErro(null);
    const novos: Anexo[] = [];
    for (const file of Array.from(files)) {
      if (file.size > MAX_ANEXO) {
        setErro(`“${file.name}” passa de 3 MB. Envie uma versão menor ou um link.`);
        continue;
      }
      const dados = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      novos.push({ nome: file.name, tipo: file.type || "application/octet-stream", dados });
    }
    setAnexos((atuais) => [...atuais, ...novos].slice(0, 3));
    if (fileRef.current) fileRef.current.value = "";
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="memorial-contribuir-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl outline-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar formulário"
          className="absolute right-3 top-3 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ameciclo"
        >
          <X className="size-5" />
        </button>

        <h2 id="memorial-contribuir-title" className="text-2xl font-bold text-gray-900">
          Contribua com o memorial
        </h2>
        <p className="mt-2 text-sm text-gray-600">
          Envie histórias, biografias, fotos ou correções — de qualquer fonte. Toda contribuição é
          revisada pela equipe antes de entrar no site.
        </p>

        {enviado ? (
          <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-6 text-center">
            <Check className="mx-auto size-8 text-green-700" />
            <p className="mt-2 font-medium text-green-900">Contribuição recebida. Obrigada!</p>
            <p className="mt-1 text-sm text-green-800">
              Nossa equipe vai revisar e entrar em contato se precisar de mais informações.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-md bg-ameciclo px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Fechar
            </button>
          </div>
        ) : (
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setErro(null);
              enviar.mutate();
            }}
          >
            <div>
              <label htmlFor="contrib-tipo" className={labelClass}>
                O que você quer enviar?
              </label>
              <select
                id="contrib-tipo"
                className={inputClass}
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
              >
                {TIPOS.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="contrib-alvo" className={labelClass}>
                Sobre quem é? <span className="font-normal text-gray-500">(opcional)</span>
              </label>
              <select
                id="contrib-alvo"
                className={inputClass}
                value={alvoId}
                onChange={(e) => setAlvoId(e.target.value)}
              >
                <option value="">Não sei / não se aplica</option>
                {vitimas.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.id} · {nomeExibicao(v)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contrib-nome" className={labelClass}>
                  Seu nome <span className="text-red-500">*</span>
                </label>
                <input
                  id="contrib-nome"
                  className={inputClass}
                  value={autorNome}
                  onChange={(e) => setAutorNome(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="contrib-email" className={labelClass}>
                  E-mail <span className="text-red-500">*</span>
                </label>
                <input
                  id="contrib-email"
                  type="email"
                  className={inputClass}
                  value={autorEmail}
                  onChange={(e) => setAutorEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="contrib-telefone" className={labelClass}>
                  Telefone <span className="font-normal text-gray-500">(opcional)</span>
                </label>
                <input
                  id="contrib-telefone"
                  className={inputClass}
                  value={autorTelefone}
                  onChange={(e) => setAutorTelefone(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="contrib-relacao" className={labelClass}>
                  Sua relação <span className="font-normal text-gray-500">(opcional)</span>
                </label>
                <input
                  id="contrib-relacao"
                  className={inputClass}
                  value={relacao}
                  onChange={(e) => setRelacao(e.target.value)}
                  placeholder="familiar, amigo, pesquisador, morador..."
                />
              </div>
            </div>

            <div>
              <label htmlFor="contrib-mensagem" className={labelClass}>
                Conte a história ou a correção <span className="text-red-500">*</span>
              </label>
              <textarea
                id="contrib-mensagem"
                rows={6}
                className={inputClass}
                value={mensagem}
                onChange={(e) => setMensagem(e.target.value)}
                placeholder="Nome completo, data, local, o que aconteceu, lembranças da pessoa..."
                required
              />
            </div>

            <div>
              <label htmlFor="contrib-fontes" className={labelClass}>
                Fontes <span className="font-normal text-gray-500">(uma por linha, opcional)</span>
              </label>
              <textarea
                id="contrib-fontes"
                rows={2}
                className={inputClass}
                value={fontes}
                onChange={(e) => setFontes(e.target.value)}
                placeholder="Links de notícias, publicações, documentos..."
              />
            </div>

            <div>
              <label htmlFor="contrib-fotos" className={labelClass}>
                Links de fotos <span className="font-normal text-gray-500">(um por linha, opcional)</span>
              </label>
              <textarea
                id="contrib-fotos"
                rows={2}
                className={inputClass}
                value={fotos}
                onChange={(e) => setFotos(e.target.value)}
                placeholder="https://drive.google.com/... ou link de uma publicação"
              />
            </div>

            <div>
              <label htmlFor="contrib-arquivos" className={labelClass}>
                Ou envie arquivos <span className="font-normal text-gray-500">(até 3, 3 MB cada)</span>
              </label>
              <input
                ref={fileRef}
                id="contrib-arquivos"
                type="file"
                accept="image/*,application/pdf"
                multiple
                className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-gray-200"
                onChange={(e) => void adicionarArquivos(e.target.files)}
              />
              {anexos.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-gray-600">
                  {anexos.map((anexo, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <FileUp className="size-3.5" />
                      <span className="truncate">{anexo.nome}</span>
                      <button
                        type="button"
                        className="text-xs text-red-600 hover:underline"
                        onClick={() => setAnexos((a) => a.filter((_, j) => j !== i))}
                      >
                        remover
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {erro && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {erro}
              </p>
            )}

            <p className="text-xs text-gray-500">
              Ao enviar, você concorda que a Ameciclo use as informações para o memorial. Seus dados
              de contato não aparecem no site.
            </p>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={enviar.isPending}
                className="inline-flex items-center gap-2 rounded-md bg-ameciclo px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                <Send className="size-4" />
                {enviar.isPending ? "Enviando..." : "Enviar contribuição"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
