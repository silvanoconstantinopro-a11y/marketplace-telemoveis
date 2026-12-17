import { useState } from 'react';
import { api } from '../../api.js';
import { Badge, Empty, Loading, Modal, PageHead, Pager, useAsync, useToast, qs } from '../../ui.jsx';
import { ACAO, ESTADO_ENC, PROXIMOS, dataHora, kz } from '../../format.js';

function Detalhe({ id, onClose, onChange }) {
  const toast = useToast();
  const { data: e, loading, reload } = useAsync(() => api.get(`/admin/encomendas/${id}`), [id]);
  const mudar = async (estado) => { try { await api.put(`/admin/encomendas/${id}/estado`, { estado }); toast('Estado actualizado.'); reload(); onChange(); } catch (err) { toast(err.message, 'bad'); } };
  return (
    <Modal title={e ? `Encomenda ${e.codigo}` : 'Encomenda'} onClose={onClose} wide>
      {loading || !e ? <Loading /> : <div className="stack">
        <div className="row wrap between"><Badge map={ESTADO_ENC} value={e.estado} /><span className="muted small">Pedido {e.pedido_codigo}</span></div>
        <dl className="kv"><dt>Cliente</dt><dd>{e.cliente} · {e.cliente_telefone}</dd><dt>Loja</dt><dd>{e.loja}</dd><dt>Destino</dt><dd>{e.municipio}, {e.provincia}</dd></dl>
        <div className="card flush"><table><tbody>{e.itens.map((i) => <tr key={i.id}><td>{i.nome}</td><td className="right num">{i.quantidade} × {kz(i.preco_unitario)}</td><td className="right num">{kz(i.total)}</td></tr>)}
          <tr><td colSpan="2" className="right"><b>Total (com entrega {kz(e.taxa_entrega)})</b></td><td className="right num"><b>{kz(e.total)}</b></td></tr></tbody></table></div>
        <ul className="timeline">{e.eventos.map((ev, i) => <li key={i}><b>{ESTADO_ENC[ev.estado]?.[0] || ev.estado}</b> <span className="muted small">{dataHora(ev.criado_em)}</span>{ev.nota && <div className="small muted">{ev.nota}</div>}</li>)}</ul>
        {(PROXIMOS[e.estado] || []).length > 0 && <div className="row wrap">{PROXIMOS[e.estado].map((s) => <button key={s} className={`btn ${s === 'cancelada' ? 'danger' : 'ghost'}`} onClick={() => mudar(s)}>{ACAO[s]}</button>)}</div>}
      </div>}
    </Modal>
  );
}
export default function Encomendas() {
  const [f, setF] = useState({ estado: '', q: '', page: 1 }); const [aberta, setAberta] = useState(null);
  const { data, loading, reload } = useAsync(() => api.get(`/admin/encomendas${qs({ ...f, limit: 15 })}`), [f]);
  return (
    <>
      <PageHead title="Encomendas" sub="Todas as encomendas da plataforma." />
      <div className="toolbar"><input placeholder="Código, cliente ou loja" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} />
        <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value, page: 1 })}><option value="">Todos os estados</option>{Object.entries(ESTADO_ENC).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select></div>
      <div className="card flush">{loading && !data ? <Loading /> : !data?.itens.length ? <Empty title="Sem encomendas" /> : (<>
        <div className="table-wrap"><table><thead><tr><th>Código</th><th>Cliente</th><th>Loja</th><th className="right">Total</th><th>Estado</th><th>Data</th></tr></thead>
          <tbody>{data.itens.map((e) => <tr key={e.id} className="click" onClick={() => setAberta(e.id)}><td><b>{e.codigo}</b></td><td>{e.cliente}</td><td>{e.loja}</td><td className="right num">{kz(e.total)}</td><td><Badge map={ESTADO_ENC} value={e.estado} /></td><td className="small">{dataHora(e.criado_em)}</td></tr>)}</tbody></table></div>
        <Pager pagina={data.pagina} limite={data.limite} total={data.total} onPage={(page) => setF({ ...f, page })} /></>)}</div>
      {aberta && <Detalhe id={aberta} onClose={() => setAberta(null)} onChange={reload} />}
    </>
  );
}
