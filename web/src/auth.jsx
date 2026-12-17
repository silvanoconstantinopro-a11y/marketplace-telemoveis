import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setTokens, getTokens } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getTokens());

  const carregar = useCallback(async () => {
    try { setUser(await api.get('/auth/me')); } catch { setTokens(null); setUser(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (getTokens()) carregar(); }, [carregar]);
  useEffect(() => {
    const h = () => setUser(null);
    window.addEventListener('sessao-expirada', h);
    return () => window.removeEventListener('sessao-expirada', h);
  }, []);

  const login = async (email, senha) => {
    const d = await api.post('/auth/login', { email, senha });
    if (d.usuario.papel === 'cliente') throw new Error('Esta área é para lojas e administradores. Os clientes usam a aplicação móvel.');
    setTokens({ access_token: d.access_token, refresh_token: d.refresh_token });
    await carregar();
    return d.usuario;
  };
  const registarLoja = async (payload) => {
    const d = await api.post('/auth/register-loja', payload);
    setTokens({ access_token: d.access_token, refresh_token: d.refresh_token });
    await carregar();
    return d;
  };
  const logout = () => { setTokens(null); setUser(null); };
  return <Ctx.Provider value={{ user, loading, login, logout, registarLoja, recarregar: carregar }}>{children}</Ctx.Provider>;
}
