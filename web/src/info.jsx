import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/* Informação pública do servidor: modo de demonstração, disponibilidade do APK e da app web. */
const Ctx = createContext({ demo: false, android: { disponivel: false }, web_app: { disponivel: false }, pronto: false });
export const useInfo = () => useContext(Ctx);

export function InfoProvider({ children }) {
  const [info, setInfo] = useState({ demo: false, android: { disponivel: false }, web_app: { disponivel: false }, pronto: false });
  useEffect(() => {
    let vivo = true;
    api.get('/app/info').then((d) => vivo && setInfo({ ...d, pronto: true })).catch(() => vivo && setInfo((s) => ({ ...s, pronto: true })));
    return () => { vivo = false; };
  }, []);
  return <Ctx.Provider value={info}>{children}</Ctx.Provider>;
}

/* Faixa fixa no topo; publica a sua altura em --bar para a barra lateral e o menu se ajustarem. */
export const DemoBar = () => {
  const { demo } = useInfo();
  const ref = useRef(null);
  useEffect(() => {
    if (!demo || !ref.current) return undefined;
    const el = ref.current; const root = document.documentElement;
    const medir = () => root.style.setProperty('--bar', `${el.offsetHeight}px`);
    medir(); window.addEventListener('resize', medir);
    return () => { window.removeEventListener('resize', medir); root.style.removeProperty('--bar'); };
  }, [demo]);
  return demo ? <div ref={ref} className="demo-bar" role="note">Modo demonstração · os pagamentos são simulados e nenhum valor é cobrado</div> : null;
};
