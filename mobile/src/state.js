import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, loadTokens, saveTokens, setOnExpire } from './api';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);
  const [cart, setCart] = useState({ itens: [], subtotal: 0, quantidade_total: 0 });
  const [favoritos, setFavoritos] = useState([]);
  const [naoLidas, setNaoLidas] = useState(0);
  const [demo, setDemo] = useState(false); // pagamentos em modo de demonstração (o servidor é que o diz)

  const refreshCart = useCallback(async () => { try { setCart(await api.get('/me/carrinho')); } catch { /* ignore */ } }, []);
  const refreshFavs = useCallback(async () => { try { setFavoritos((await api.get('/me/favoritos')).map((p) => p.id)); } catch { /* ignore */ } }, []);
  const refreshNotifs = useCallback(async () => { try { setNaoLidas((await api.get('/me/notificacoes')).nao_lidas); } catch { /* ignore */ } }, []);
  const afterLogin = useCallback(async () => { await Promise.all([refreshCart(), refreshFavs(), refreshNotifs()]); }, [refreshCart, refreshFavs, refreshNotifs]);

  useEffect(() => {
    api.get('/health').then((h) => setDemo(h?.pagamentos === 'SIMULATED')).catch(() => {});
    setOnExpire(() => { setUser(null); setCart({ itens: [], subtotal: 0, quantidade_total: 0 }); setFavoritos([]); });
    (async () => {
      if (await loadTokens()) {
        try { const me = await api.get('/auth/me'); if (me.papel === 'cliente') { setUser(me); await afterLogin(); } else await saveTokens(null); } catch { await saveTokens(null); }
      }
      setReady(true);
    })();
  }, [afterLogin]);

  const entrar = async (path, body) => {
    const d = await api.post(path, body);
    if (d.usuario.papel !== 'cliente') throw new Error('Esta aplicação é para clientes. Lojas e administradores usam o portal web.');
    await saveTokens({ access_token: d.access_token, refresh_token: d.refresh_token });
    setUser(d.usuario); await afterLogin();
  };
  const login = (email, senha) => entrar('/auth/login', { email, senha });
  const registar = (dados) => entrar('/auth/register', dados);
  const sair = async () => { await saveTokens(null); setUser(null); setCart({ itens: [], subtotal: 0, quantidade_total: 0 }); setFavoritos([]); setNaoLidas(0); };
  const setQtd = async (produtoId, quantidade) => setCart(await api.put(`/me/carrinho/${produtoId}`, { quantidade }));
  const toggleFav = async (produtoId) => {
    const is = favoritos.includes(produtoId);
    await (is ? api.del(`/me/favoritos/${produtoId}`) : api.put(`/me/favoritos/${produtoId}`));
    setFavoritos(is ? favoritos.filter((x) => x !== produtoId) : [...favoritos, produtoId]);
  };
  return <Ctx.Provider value={{ ready, user, cart, favoritos, naoLidas, demo, login, registar, sair, setQtd, toggleFav, refreshCart, refreshNotifs, setUser }}>{children}</Ctx.Provider>;
}
