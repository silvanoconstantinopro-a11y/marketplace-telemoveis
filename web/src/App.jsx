import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { useAsync, Loading } from './ui.jsx';
import { api } from './api.js';
import { Ico, LogoMark } from './icons.jsx';
import { DemoBar } from './info.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import RegisterStore from './pages/RegisterStore.jsx';
import LojaDashboard from './pages/loja/Dashboard.jsx';
import LojaProdutos from './pages/loja/Produtos.jsx';
import ProdutoForm from './pages/loja/ProdutoForm.jsx';
import LojaEncomendas from './pages/loja/Encomendas.jsx';
import LojaZonas from './pages/loja/Zonas.jsx';
import LojaPerfil from './pages/loja/Perfil.jsx';
import LojaRelatorios from './pages/loja/Relatorios.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminLojas from './pages/admin/Lojas.jsx';
import AdminProdutos from './pages/admin/Produtos.jsx';
import AdminClientes from './pages/admin/Clientes.jsx';
import AdminEncomendas from './pages/admin/Encomendas.jsx';
import AdminFinanceiro from './pages/admin/Financeiro.jsx';
import AdminReclamacoes from './pages/admin/Reclamacoes.jsx';
import AdminCatalogo from './pages/admin/Catalogo.jsx';
import AdminLocalizacoes from './pages/admin/Localizacoes.jsx';
import AdminConfig from './pages/admin/Configuracoes.jsx';

const NAV = {
  loja: [
    ['Resumo', '/loja', 'home'], ['Produtos', '/loja/produtos', 'box'], ['Encomendas', '/loja/encomendas', 'receipt'], ['Relatórios', '/loja/relatorios', 'chart'],
    ['Zonas de entrega', '/loja/zonas', 'pin'], ['Perfil da loja', '/loja/perfil', 'store'],
  ],
  admin: [
    ['Resumo', '/admin', 'home'], ['Lojas', '/admin/lojas', 'store'], ['Produtos', '/admin/produtos', 'box'], ['Clientes', '/admin/clientes', 'users'], ['Encomendas', '/admin/encomendas', 'receipt'],
    ['Pagamentos e comissões', '/admin/financeiro', 'wallet'], ['Reclamações', '/admin/reclamacoes', 'alert'], ['Marcas, planos e banners', '/admin/catalogo', 'tag'],
    ['Localizações', '/admin/localizacoes', 'map'], ['Configurações e auditoria', '/admin/configuracoes', 'settings'],
  ],
};

function Shell({ papel }) {
  const { user, logout } = useAuth();
  const notifs = useAsync(() => api.get(`/${papel}/notificacoes`), [useLocation().pathname]);
  const naoLidas = notifs.data?.nao_lidas || 0;
  return (
    <>
      <DemoBar />
      <div className="shell">
        <aside className="side">
          <Link to="/" className="brand" style={{ textDecoration: 'none' }} title="Ver página pública">
            <span className="brand-mark"><LogoMark /></span>
            <span>{papel === 'admin' ? 'Administração' : user.loja?.nome || 'Minha loja'}<small>{papel === 'admin' ? 'Painel da plataforma' : 'Painel da loja'}</small></span>
          </Link>
          {NAV[papel].map(([t, to, ic]) => <NavLink key={to} to={to} end={to === `/${papel}`} className="nav"><Ico n={ic} />{t}</NavLink>)}
          <NavLink to={`/${papel}/notificacoes`} className="nav"><Ico n="bell" />Notificações {naoLidas > 0 && <span className="badge warn">{naoLidas}</span>}</NavLink>
          <div className="me"><div className="who">{user.nome}</div><div className="mail">{user.email}</div><button onClick={logout}><Ico n="logout" size={16} />Terminar sessão</button></div>
        </aside>
        <main className="main"><Outlet /></main>
      </div>
    </>
  );
}

function Notificacoes({ papel }) {
  const { data, loading, reload } = useAsync(() => api.get(`/${papel}/notificacoes`));
  if (loading) return <Loading />;
  return (
    <>
      <div className="page-head"><h1>Notificações</h1><button className="btn ghost" onClick={async () => { await api.post(`/${papel}/notificacoes/ler`); reload(); }}>Marcar todas como lidas</button></div>
      <div className="card flush">
        {data.itens.length === 0 ? <div className="empty"><strong>Sem notificações</strong>Os avisos de encomendas, stock e aprovações aparecem aqui.</div> :
          <table><tbody>{data.itens.map((n) => (
            <tr key={n.id} style={{ fontWeight: n.lida ? 400 : 700 }}><td>{n.titulo}<div className="muted small" style={{ fontWeight: 400 }}>{n.mensagem}</div></td>
              <td className="right muted small">{new Date(n.criado_em).toLocaleString('pt-AO')}</td></tr>))}</tbody></table>}
      </div>
    </>
  );
}

function Guard({ papel }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.papel !== papel) return <Navigate to={user.papel === 'admin' ? '/admin' : '/loja'} replace />;
  return <Shell papel={papel} />;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  const home = user ? (user.papel === 'admin' ? '/admin' : '/loja') : '/login';
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/baixar" element={<Navigate to="/#baixar" replace />} />
      <Route path="/login" element={user ? <Navigate to={home} replace /> : <Login />} />
      <Route path="/registo-loja" element={user ? <Navigate to={home} replace /> : <RegisterStore />} />
      <Route path="/loja" element={<Guard papel="loja" />}>
        <Route index element={<LojaDashboard />} />
        <Route path="produtos" element={<LojaProdutos />} />
        <Route path="produtos/novo" element={<ProdutoForm />} />
        <Route path="produtos/:id" element={<ProdutoForm />} />
        <Route path="encomendas" element={<LojaEncomendas />} />
        <Route path="relatorios" element={<LojaRelatorios />} />
        <Route path="zonas" element={<LojaZonas />} />
        <Route path="perfil" element={<LojaPerfil />} />
        <Route path="notificacoes" element={<Notificacoes papel="loja" />} />
      </Route>
      <Route path="/admin" element={<Guard papel="admin" />}>
        <Route index element={<AdminDashboard />} />
        <Route path="lojas" element={<AdminLojas />} />
        <Route path="produtos" element={<AdminProdutos />} />
        <Route path="clientes" element={<AdminClientes />} />
        <Route path="encomendas" element={<AdminEncomendas />} />
        <Route path="financeiro" element={<AdminFinanceiro />} />
        <Route path="reclamacoes" element={<AdminReclamacoes />} />
        <Route path="catalogo" element={<AdminCatalogo />} />
        <Route path="localizacoes" element={<AdminLocalizacoes />} />
        <Route path="configuracoes" element={<AdminConfig />} />
        <Route path="notificacoes" element={<Notificacoes papel="admin" />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
