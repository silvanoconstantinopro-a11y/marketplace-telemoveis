import { useState } from 'react';
import { api } from '../../api.js';
import { Empty, Field, Loading, Modal, PageHead, useAsync, useToast, qs } from '../../ui.jsx';
import { dataHora } from '../../format.js';

const EST = { aberta: 'warn', em_analise: 'info', resolvida: 'ok', rejeitada: 'bad' };
export default function Reclamacoes() {
  const toast = useToast(); const [estado, setEstado] = useState(''); const [sel, setSel] = useState(null); const [resp, setResp] = useState('');
  const { data, loading, reload } = useAsync(() => api.get(`/admin/reclamacoes${qs({ estado })}`), [estado]);
  const responder = async (novo) => {
    try { await api.put(`/admin/reclamacoes/${sel.id}`, { estado: novo, resposta: resp || undefined }); toast('Resposta enviada.'); setSel(null); setResp(''); reload(); } catch (e) { toast(e.message, 'bad'); }
  };
  return (
    <>
      <PageHead title="Reclamações" sub="Pedidos de ajuda dos clientes." />
      <div className="toolbar"><select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todas</option><option value="aberta">Abertas</option><option value="em_analise">Em análise</option><option value="resolvida">Resolvidas</option><option value="rejeitada">Rejeitadas</option></select></div>
      <div className="card flush">{loading && !data ? <Loading /> : !data?.length ? <Empty title="Sem reclamações" /> : <table><thead><tr><th>Assunto</th><th>Cliente</th><th>Encomenda</th><th>Estado</th><th>Data</th></tr></thead>
        <tbody>{data.map((r) => <tr key={r.id} className="click" onClick={() => { setSel(r); setResp(r.resposta || ''); }}><td><b>{r.assunto}</b></td><td>{r.cliente}</td><td className="small">{r.encomenda_codigo || '–'}</td><td><span className={`badge ${EST[r.estado]}`}>{r.estado.replace('_', ' ')}</span></td><td className="small">{dataHora(r.criado_em)}</td></tr>)}</tbody></table>}</div>
      {sel && <Modal title={sel.assunto} onClose={() => setSel(null)}><div className="stack"><p style={{ margin: 0 }}>{sel.mensagem}</p><p className="muted small" style={{ margin: 0 }}>{sel.cliente} · {sel.telefone}</p>
        <Field label="Resposta ao cliente"><textarea value={resp} onChange={(e) => setResp(e.target.value)} /></Field>
        <div className="row wrap"><button className="btn ghost" onClick={() => responder('em_analise')}>Marcar em análise</button><button className="btn" onClick={() => responder('resolvida')}>Resolver</button><button className="btn danger" onClick={() => responder('rejeitada')}>Rejeitar</button></div></div></Modal>}
    </>
  );
}
