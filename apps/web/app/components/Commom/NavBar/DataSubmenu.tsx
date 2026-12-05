import { Link, useRouterState } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { ComingSoonButton } from "./ComingSoonButton";

type DataSubPage = {
  name: string;
  url: string;
  icon: string;
  /** Não clicável: alterna entre o nome e "EM BREVE" até a página existir. */
  comingSoon?: boolean;
};

// Itens "em breve" ficam comentados: incluir no array somente quando a página entrar.
//   { name: "Ideciclo", url: "/dados/ideciclo", icon: "/icons/dados/navbar/ideciclo.svg", comingSoon: true },
//   { name: "Bicicletários", url: "/dados/bicicletarios", icon: "/icons/dados/navbar/bicicletarios.svg", comingSoon: true },
//   { name: "Orçamentário", url: "/dados/orcamento-mobilidade", icon: "/icons/dados/navbar/orcamento-da-mobilidade.svg", comingSoon: true },
//   { name: "Multas", url: "/dados/multas", icon: "/icons/dados/navbar/multas.svg", comingSoon: true },
//   { name: "Memorial", url: "/dados/memorial", icon: "/icons/dados/navbar/memorial.svg", comingSoon: true },
// Ícones do submenu usam as variantes em /icons/dados/navbar/ (teal trocado
// por branco para contrastar com a barra teal; o vermelho se mantém).
const dataSubPages: DataSubPage[] = [
  { name: "Publicações", url: "/dados/documentos", icon: "/icons/dados/navbar/relatorio.svg" },
  { name: "Contagens", url: "/dados/contagens", icon: "/icons/dados/navbar/contagem.svg" },
  { name: "Perfil", url: "/dados/perfil", icon: "/icons/dados/navbar/perfil.svg" },
  { name: "Cicloviário", url: "/dados/execucaocicloviaria", icon: "/icons/dados/navbar/cicloviario.svg" },
  { name: "Sinistros", url: "/dados/chamados-de-sinistros", icon: "/icons/dados/navbar/chamados-de-sinistros.svg" },
  { name: "Vias Inseguras", url: "/dados/viasinseguras", icon: "/icons/dados/navbar/vias-inseguras.svg" },
  { name: "Mortes", url: "/dados/sinistros-fatais", icon: "/icons/dados/navbar/sinistros-fatais.svg" },
  { name: "Atlas", url: "/dados/ciclodados", icon: "/icons/dados/navbar/atlas-cicloviario.svg" },
];

export function DataSubmenu() {
  const location = useRouterState({ select: (s) => s.location });

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.15 }}
      className="submenu-container fixed top-14 left-0 right-0 z-150 shadow-lg pointer-events-auto"
      style={{backgroundColor: '#008080'}}
      id="dados-submenu"
      role="navigation"
      aria-label="Submenu de dados"
    >
      <div className="w-full flex items-center justify-center px-8 py-1 m-0">
        <div className="hidden xl:flex items-center justify-start flex-wrap gap-1 py-1">
          {dataSubPages.map((subPage, _index) => {
            const isActive = !subPage.comingSoon && (location.pathname === subPage.url || 
              location.pathname.startsWith(subPage.url + '/'));
            const isComingSoon = subPage.comingSoon;
            
            if (isComingSoon) {
              return <ComingSoonButton key={subPage.name} name={subPage.name} icon={subPage.icon} />;
            }
            
            return (
              <Link
                key={subPage.name}
                to={subPage.url}
                className={`text-white text-xs font-medium tracking-wide px-3 py-1 rounded-md relative group transition-all duration-300 z-81 pointer-events-auto hover:bg-white/10 flex items-center gap-2 ${
                  isActive ? 'bg-white/20 font-semibold shadow-xs' : ''
                }`}
              >
                {subPage.icon && (
                  <img src={subPage.icon} alt="" className="w-6 h-6 object-contain" aria-hidden="true" />
                )}
                <span className="relative z-10">{subPage.name}</span>
                {isActive && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 bg-white/15 rounded-md"
                    initial={false}
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                  />
                )}
              </Link>
            );
          })}
        </div>
        
        <div className="xl:hidden flex items-center justify-center py-1 overflow-x-auto scrollbar-hide">
          <div className="flex items-center flex-wrap justify-start gap-1 py-1">
            {dataSubPages.map((subPage, _index) => {
              const isActive = !subPage.comingSoon && (location.pathname === subPage.url || 
                location.pathname.startsWith(subPage.url + '/'));
              const isComingSoon = subPage.comingSoon;
              
              if (isComingSoon) {
                return <ComingSoonButton key={subPage.name} name={subPage.name} icon={subPage.icon} />;
              }
              
              return (
                <Link
                  key={subPage.name}
                  to={subPage.url}
                  className={`text-white text-xs font-medium tracking-wide px-3 py-1 rounded-md relative group transition-all duration-300 z-81 pointer-events-auto hover:bg-white/10 whitespace-nowrap flex items-center gap-2 ${
                    isActive ? 'bg-white/20 font-semibold shadow-xs' : ''
                  }`}
                >
                  {subPage.icon && (
                    <img src={subPage.icon} alt="" className="w-6 h-6 object-contain" aria-hidden="true" />
                  )}
                  <span className="relative z-10">{subPage.name}</span>
                  {isActive && (
                    <motion.div
                      layoutId="activeTabMobile"
                      className="absolute inset-0 bg-white/15 rounded-md"
                      initial={false}
                      transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                    />
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
}