import { Link } from "@tanstack/react-router";
import NotFoundGame from "./not-found-game/NotFoundGame";

export default function PageNotFound() {
    return (
        <div className="flex min-h-[calc(100vh-3.5rem)] flex-col items-center justify-center px-4 py-12 text-gray-900 sm:px-6 sm:py-16">
            <h1 className="text-center text-2xl font-bold sm:text-3xl">
                Você se perdeu no trajeto :)
            </h1>
            <p className="mt-3 max-w-md text-center text-base text-gray-600 sm:text-lg">
                Essa página não existe, mas nada como um pedal para relaxar
                enquanto você encontra o caminho de volta.
            </p>

            <div className="mt-10 w-full max-w-[600px]">
                <NotFoundGame />
            </div>

            <p className="mt-4 font-mono text-xs text-gray-400">
                ERR_404_PAGINA_NAO_ENCONTRADA
            </p>

            <Link to="/" className="mt-8 rounded-md bg-ameciclo px-5 py-2.5 text-white transition-colors hover:opacity-90">
                Voltar para a página inicial
            </Link>
        </div>
    )
}
