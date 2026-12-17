import { useState } from 'react';
import { api } from '../../api.js';
import { Empty, Loading, PageHead, useAsync, useToast, qs } from '../../ui.jsx';
import { data as dt, kz } from '../../format.js';

export default function Clientes() {
  const toast = useToast(); const [q, setQ] = useState('');
  const { data, loading, reload } = useAsync(() => api.get(`/admin/clientes${qs({ q, limit: 50 })}`), [q]);
  const toggle = async (c) => { try { await api.put(`/admin/usuarios/${c.id}/ativo`, { ativo: !c.ativo }); reload(); } catch (e) { toast(e.message, 'bad'); } };
  return (
    <>
      <PageHead title="Clientes" sub="Contas criadas na aplicação móvel." />
      <div className="toolbar"><input placeholder="Nome, e-mail ou telefone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="card flush">{loading && !data ? <Loading /> : !data?.length ? <Empty title="Sem clientes" /> : <div className="table-wrap"><table>
        <thead><tr><th>Cliente</th><th>Contacto</th><th className="right">Encomendas</th><th className="right">Total gasto</th><th>Registo</th><th></th></tr></thead>
        <tbody>{data.map((c) => <tr key={c.id}><td><b>{c.nome}</b> {!c.ativo && <span className="badge bad">Desactivado</span>}</td><td className="small">{c.email}<br />{c.telefone}</td><td className="right num">{c.encomendas}</td><td className="right num">{kz(c.gasto)}</td><td className="small">{dt(c.criado_em)}</td>
          <td className="right"><button className="btn sm ghost" onClick={() => toggle(c)}>{c.ativo ? 'Desactivar' : 'Activar'}</button></td></tr>)}</tbody></table></div>}</div>
    </>
  );
}
