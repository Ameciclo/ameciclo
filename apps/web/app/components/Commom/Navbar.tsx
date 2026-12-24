import { Link, useRouterState } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AmecicloLogo } from "./NavBar/AmecicloLogo";
import { NavbarLogo } from "./NavBar/NavbarLogo";
import { DataSubmenu } from "./NavBar/DataSubmenu";

// Itens "em breve" ficam comentados: incluir no array somente quando a página entrar.
//   { name: "Ideciclo", url: "/dados/ideciclo", comingSoon: true },
//   { name: "Bicicletários", url: "/dados/bicicletarios", comingSoon: true },
//   { name: "Orçamentário", url: "/dados/orcamento-mobilidade", comingSoon: true },
//   { name: "Multas", url: "/dados/multas", comingSoon: true },
//   { name: "Memorial", url: "/dados/memorial", comingSoon: true },
type DataSubPage = { name: string; url: string; comingSoon?: boolean };
const dataSubPages: DataSubPage[] = [
  { name: "Nossas Publicações", url: "/dados/documentos" },
  { name: "Contagens de Ciclistas", url: "/dados/contagens" },
  { name: "Pesquisa Perfil", url: "/dados/perfil" },
  { name: "Execução Cicloviária", url: "/dados/execucaocicloviaria" },
  { name: "Chamados de Sinistros com Vítima", url: "/dados/chamados-de-sinistros" },
  { name: "Vias Inseguras", url: "/dados/viasinseguras" },
  { name: "Mortes no Trânsito", url: "/dados/sinistros-fatais" },
  { name: "Atlas Cicloviário", url: "/dados/atlas" },
];

export const Navbar = ({ pages }: any) => {
  const pagesDefault = [
    { name: "Inicial", url: "/" },
    { name: "Quem Somos", url: "/quemsomos" },
    { name: "Agenda", url: "/agenda" },
    { name: "Projetos", url: "/projetos" },
    { name: "Dados", url: "/dados" },
    { name: "Contato", url: "/contato" },
  ];
  if (!pages) pages = pagesDefault;
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSubmenuVisible, setIsSubmenuVisible] = useState(false);
  const location = useRouterState({ select: (s) => s.location });

  useEffect(() => {
    const handleScroll = () => {
      const scrolled = window.scrollY > 1;
      
      setIsHeaderScrolled(scrolled);
    };

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!target.closest('.submenu-container') && !target.closest('.dados-button')) {
        setIsSubmenuVisible(false);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("click", handleClickOutside);
    handleScroll();
    
    return () => {
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("click", handleClickOutside);
    };
  }, []);

  return (
    <>
      <motion.nav
        animate={{ y: 0 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        className={"flex fixed top-0 left-0 right-0 items-center h-14 z-80 text-white transition-shadow duration-300 bg-ameciclo shadow-xs"}
      >
        <div className="w-full flex items-center justify-between px-4 lg:px-32 xl:px-32 py-0 m-0">
          {!isMenuOpen && (
            <Link to="/" aria-label="Ir para o site da Ameciclo" className="relative z-85 pointer-events-auto" preload="intent">
              <AmecicloLogo isScrolled={isHeaderScrolled || isSubmenuVisible || location.pathname === '/dados/atlas'} />
            </Link>
          )}
          {isMenuOpen && <div className="lg:hidden" />}

          <div className="hidden lg:flex space-x-8">
            <BigMenu pages={pages} setIsSubmenuVisible={setIsSubmenuVisible} isSubmenuVisible={isSubmenuVisible} />
          </div>

          <button
            aria-label={isMenuOpen ? "Fechar menu de navegação" : "Abrir menu de navegação"}
            aria-expanded={isMenuOpen}
            className="lg:hidden relative w-10 h-10 flex justify-center items-center z-70 rounded-md hover:bg-white/10 transition-colors duration-200"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            <div className="relative w-6 h-6 flex flex-col justify-center">
              <span className={`absolute w-6 h-0.5 bg-white rounded-full transition-all duration-300 ease-in-out ${isMenuOpen ? "top-3 rotate-45" : "top-1.5"}`}></span>
              <span className={`absolute w-6 h-0.5 bg-white rounded-full transition-all duration-300 ease-in-out ${isMenuOpen ? "opacity-0 scale-0" : "top-3 opacity-100 scale-100"}`}></span>
              <span className={`absolute w-6 h-0.5 bg-white rounded-full transition-all duration-300 ease-in-out ${isMenuOpen ? "top-3 -rotate-45" : "top-4.5"}`}></span>
            </div>
          </button>
        </div>

      </motion.nav>



      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="lg:hidden fixed inset-0 bg-black/50 z-[90]"
              onClick={() => setIsMenuOpen(false)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.3, ease: "easeInOut" }}
              className="lg:hidden fixed inset-0 h-full w-full max-w-none bg-ameciclo shadow-2xl z-[100] overflow-y-auto"
            >
              <SmallMenu pages={pages} closeMenu={() => setIsMenuOpen(false)} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

function BigMenu({ pages, setIsSubmenuVisible, isSubmenuVisible }: any) {
  const location = useRouterState({ select: (s) => s.location });
  
  const isActivePage = (pageUrl: string) => {
    if (pageUrl === "/") {
      return location.pathname === "/";
    }
    return location.pathname.startsWith(pageUrl);
  };

  return (
    <ul className="flex space-x-6 h-full">
      {pages.map((page: any, _i: any) => {
        const isActive = isActivePage(page.url);
        const isDadosPage = page.url === '/dados';
        return (
          <li key={page.name} className={`h-full relative group`}>
            <div className={`uppercase h-14 flex items-center relative ${
              isActive ? 'font-semibold' : 'text-white'
            } ${isDadosPage ? 'dados-button' : ''}`}>
              <Link to={page.url} className="flex items-center" preload="intent">
                <span>{page.name}</span>
              </Link>
              {isDadosPage && (
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    setIsSubmenuVisible(!isSubmenuVisible);
                  }}
                  className="ml-1 p-1 hover:bg-white/10 rounded-sm transition-colors"
                  aria-label={isSubmenuVisible ? "Fechar submenu de dados" : "Abrir submenu de dados"}
                  aria-expanded={isSubmenuVisible}
                  aria-controls="dados-submenu"
                  aria-haspopup="true"
                >
                  <svg className={`w-3 h-3 transition-transform duration-200 ${isSubmenuVisible ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              )}
              <span className={`absolute left-0 bottom-0 h-0.5 transition-all duration-300 ease-out ${
                isActive ? 'w-full bg-white' : 'w-0 bg-white group-hover:w-full'
              }`}></span>
            </div>
            <AnimatePresence>
              {isDadosPage && isSubmenuVisible && <DataSubmenu />}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}

function SmallMenu({ pages, closeMenu }: any) {
  const location = useRouterState({ select: (s) => s.location });
  const [isDataSubmenuOpen, setIsDataSubmenuOpen] = useState(false);
  
  const isActivePage = (pageUrl: string) => {
    if (pageUrl === "/") {
      return location.pathname === "/";
    }
    return location.pathname.startsWith(pageUrl);
  };

  const handleLinkClick = () => {
    closeMenu();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between border-b border-white/20 p-4">
        <NavbarLogo className="h-10 w-auto" />
        <button
          onClick={closeMenu}
          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors"
          aria-label="Fechar menu"
        >
          <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      
      <nav className="flex-1 px-6 py-8">
        <ul className="space-y-2" role="menu" aria-label="Menu de navegação">
          {pages.map((page: any, index: number) => {
            const isActive = isActivePage(page.url);
            const isDadosPage = page.url === '/dados';
            
            return (
              <motion.li
                key={page.name}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1, duration: 0.3 }}
              >
                {isDadosPage ? (
                  <div>
                    <div
                      className={`flex items-center rounded-lg transition-all duration-200 ${
                        isActive ? 'bg-white/20' : 'hover:bg-white/10'
                      }`}
                    >
                      <Link
                        to={page.url}
                        className={`flex-1 px-4 py-3 text-white uppercase font-medium ${isActive ? 'font-bold' : ''}`}
                        onClick={handleLinkClick}
                        preload="intent"
                        aria-current={isActive ? 'page' : undefined}
                      >
                        {page.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => setIsDataSubmenuOpen(!isDataSubmenuOpen)}
                        className="mr-1 rounded-md p-3 text-white transition-colors hover:bg-white/10"
                        aria-label={`${page.name} - ${isDataSubmenuOpen ? 'Fechar submenu' : 'Abrir submenu'}`}
                        aria-expanded={isDataSubmenuOpen}
                        aria-controls="dados-submenu-mobile"
                      >
                        <svg className={`w-4 h-4 transition-transform duration-200 ${isDataSubmenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    </div>
                    
                    <AnimatePresence>
                      {isDataSubmenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                          id="dados-submenu-mobile"
                          role="region"
                          aria-label="Submenu de dados"
                        >
                          <div className="pl-4 pt-2 space-y-1">
                            {dataSubPages.map((subPage) => {
                              const isSubActive = !subPage.comingSoon && (location.pathname === subPage.url || 
                                location.pathname.startsWith(subPage.url + '/'));

                              if (subPage.comingSoon) {
                                return (
                                  <div
                                    key={subPage.name}
                                    aria-disabled="true"
                                    className="block px-3 py-2 rounded text-white/60 text-sm cursor-not-allowed select-none flex items-center gap-2"
                                  >
                                    {subPage.name}
                                    <span className="text-[10px] font-semibold uppercase tracking-wide bg-white/10 rounded px-1.5 py-0.5">
                                      Em breve
                                    </span>
                                  </div>
                                );
                              }

                              return (
                                <Link
                                  key={subPage.name}
                                  to={subPage.url}
                                  className={`block px-3 py-2 rounded text-white text-sm transition-all duration-200 ${
                                    isSubActive 
                                      ? 'bg-white/15 font-semibold' 
                                      : 'hover:bg-white/10'
                                  }`}
                                  onClick={handleLinkClick}
                                  preload="intent"
                                >
                                  {subPage.name}
                                </Link>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  <Link
                    to={page.url}
                    className={`block px-4 py-3 rounded-lg text-white uppercase font-medium transition-all duration-200 ${
                      isActive 
                        ? 'bg-white/20 font-bold' 
                        : 'hover:bg-white/10'
                    }`}
                    onClick={handleLinkClick}
                    preload="intent"
                  >
                    {page.name}
                  </Link>
                )}
              </motion.li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
