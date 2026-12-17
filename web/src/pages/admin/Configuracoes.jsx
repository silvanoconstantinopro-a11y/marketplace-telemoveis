import { useState } from 'react';
import { api } from '../../api.js';
import { Empty, Field, Loading, PageHead, Pager, useAsync, useToast } from '../../ui.jsx';
import { dataHora } from '../../format.js';

function Config() {
  const toast = useToast(); const { data, loading } = useAsync(() => api.get('/admin/configuracoes')); const [v, setV] = useState({});
  if (loading) return <Loading />;
  const save = async (c) => { try { await api.put(`/admin/configuracoes/${c.chave}`, { valor: String(v[c.chave] ?? c.valor) }); toast('Configuração guardada.'); } catch (e) { toast(e.message, 'bad'); } };
  return <div className="stack" style={{ maxWidth: 720 }}>{data.map((c) => (
    <div className="card" key={c.chave}><Field label={c.chave.replace(/_/g, ' ')} hint={c.descricao}>
      <div className="row">{c.chave === 'aprovacao_produtos' ? <select value={v[c.chave] ?? c.valor} onChange={(e) => setV({ ...v, [c.chave]: e.target.value })}><option value="manual">Manual (o administrador aprova)</option><option value="automatica">Automática (publica de imediato)</option></select>
        : <input value={v[c.chave] ?? c.valor} onChange={(e) => setV({ ...v, [c.chave]: e.target.value })} />}<button className="btn" onClick={() => save(c)}>Guardar</button></div></Field></div>))}</div>;
}
function Auditoria() {
  const [page, setPage] = useState(1); const { data, loading } = useAsync(() => api.get(`/admin/auditoria?page=${page}&limit=25`), [page]);
  if (loading && !data) return <Loading />;
  return <div className="card flush">{!data.length ? <Empty title="Sem registos" /> : <><div className="table-wrap"><table><thead><tr><th>Data</th><th>Utilizador</th><th>Acção</th><th>Entidade</th><th>Detalhes</th></tr></thead>
    <tbody>{data.map((a) => <tr key={a.id}><td className="small">{dataHora(a.criado_em)}</td><td>{a.utilizador || '–'}</td><td>{a.acao}</td><td className="small">{a.entidade} {a.entidade_id}</td><td className="small muted">{a.detalhes ? JSON.stringify(a.detalhes) : ''}</td></tr>)}</tbody></table></div>
    <Pager pagina={page} limite={25} total={data.length < 25 ? (page - 1) * 25 + data.length : page * 25 + 1} onPage={setPage} /></>}</div>;
}
export default function Configuracoes() {
  const [tab, setTab] = useState('config');
  return (<><PageHead title="Configurações e auditoria" sub="Regras gerais da plataforma e registo de acções sensíveis." />
    <div className="tabs">{[['config', 'Configurações'], ['auditoria', 'Auditoria']].map(([k, t]) => <button key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{t}</button>)}</div>
    {tab === 'config' ? <Config /> : <Auditoria />}</>);
}
