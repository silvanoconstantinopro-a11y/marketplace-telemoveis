import { useState } from 'react';
import { api } from '../../api.js';
import { Badge, Empty, ErrorBox, Field, Loading, Modal, PageHead, Pager, useAsync, useToast, qs } from '../../ui.jsx';
import { ACAO, ESTADO_ENC, PROXIMOS, dataHora, kz } from '../../format.js';

function Detalhe({ id, onClose, onChange }) {
  const toast = useToast();
  const { data: e, loading, reload } = useAsync(() => api.get(`/loja/encomendas/${id}`), [id]);
  const [nota, setNota] = useState(''); const [rastreio, setRastreio] = useState('');
  const mudar = async (estado) => {
    if (estado === 'cancelada' && !confirm('Cancelar esta encomenda? O stock será devolvido e o administrador tratará do reembolso.')) return;
    try { await api.put(`/loja/encomendas/${id}/estado`, { estado, nota: nota || undefined, rastreio: rastreio || undefined }); toast('Estado actualizado.'); setNota(''); reload(); onChange(); }
    catch (err) { toast(err.message, 'bad'); }
  };
  return (
    <Modal title={e ? `Encomenda ${e.codigo}` : 'Encomenda'} onClose={onClose} wide>
      {loading || !e ? <Loading /> : (
        <div className="stack">
          <div className="row wrap between"><Badge map={ESTADO_ENC} value={e.estado} /><span className="muted small">Pagamento: {e.pagamento_estado}{e.pagamento_simulado ? ' (simulado)' : ''}</span></div>
          <div className="grid g2">
            <dl className="kv"><dt>Cliente</dt><dd>{e.cliente}</dd><dt>Destinatário</dt><dd>{e.destinatario} · {e.telefone}</dd>
              <dt>Entrega</dt><dd>{[e.provincia, e.municipio, e.comuna, e.bairro].filter(Boolean).join(', ')}{e.referencia ? ` (${e.referencia})` : ''}</dd>
              <dt>Previsão</dt><dd>{e.previsao ? new Date(e.previsao).toLocaleDateString('pt-AO') : '–'}{e.codigo_rastreio ? ` · Rastreio ${e.codigo_rastreio}` : ''}</dd></dl>
            <ul className="timeline">{e.eventos.map((ev, i) => <li key={i}><b>{ESTADO_ENC[ev.estado]?.[0] || ev.estado}</b> <span className="muted small">{dataHora(ev.criado_em)}</span>{ev.nota && <div className="small muted">{ev.nota}</div>}</li>)}</ul>
          </div>
          <div className="card flush"><table><thead><tr><th>Produto</th><th className="right">Preço</th><th className="right">Qtd.</th><th className="right">Total</th></tr></thead>
            <tbody>{e.itens.map((i) => <tr key={i.id}><td>{i.nome}</td><td className="right num">{kz(i.preco_unitario)}</td><td className="right num">{i.quantidade}</td><td className="right num">{kz(i.total)}</td></tr>)}
              <tr><td colSpan="3" className="right muted">Entrega</td><td className="right num">{kz(e.taxa_entrega)}</td></tr>
              <tr><td colSpan="3" className="right"><b>Total</b></td><td className="right num"><b>{kz(e.total)}</b></td></tr></tbody></table></div>
          {(PROXIMOS[e.estado] || []).length > 0 && (
            <div className="card stack sm"><h3>Actualizar estado</h3>
              <div className="form-grid"><Field label="Nota (opcional)"><input value={nota} onChange={(x) => setNota(x.target.value)} /></Field>
                {PROXIMOS[e.estado].includes('enviada') && <Field label="Código de rastreio (opcional)"><input value={rastreio} onChange={(x) => setRastreio(x.target.value)} /></Field>}</div>
              <div className="row wrap">{PROXIMOS[e.estado].map((s) => <button key={s} className={`btn ${s === 'cancelada' ? 'danger' : ''}`} onClick={() => mudar(s)}>{ACAO[s]}</button>)}</div></div>)}
        </div>)}
    </Modal>
  );
}

export default function Encomendas() {
  const [f, setF] = useState({ estado: '', q: '', page: 1 }); const [aberta, setAberta] = useState(null);
  const { data, loading, error, reload } = useAsync(() => api.get(`/loja/encomendas${qs({ ...f, limit: 15 })}`), [f]);
  return (
    <>
      <PageHead title="Encomendas" sub="Pedidos pagos pelos clientes, prontos a preparar." />
      <div className="toolbar"><input placeholder="Código ou cliente" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} />
        <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value, page: 1 })}><option value="">Todos os estados</option>{Object.entries(ESTADO_ENC).filter(([k]) => k !== 'aguarda_pagamento').map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select></div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      <div className="card flush">{loading && !data ? <Loading /> : !data?.itens.length ? <Empty title="Sem encomendas">Quando um cliente pagar, a encomenda aparece aqui.</Empty> : (<>
        <div className="table-wrap"><table><thead><tr><th>Código</th><th>Cliente</th><th>Destino</th><th className="right">Unid.</th><th className="right">Total</th><th>Estado</th><th>Data</th></tr></thead>
          <tbody>{data.itens.map((e) => <tr key={e.id} className="click" onClick={() => setAberta(e.id)}><td><b>{e.codigo}</b></td><td>{e.cliente}</td><td className="small">{e.municipio}, {e.provincia}</td><td className="right num">{e.unidades}</td><td className="right num">{kz(e.total)}</td><td><Badge map={ESTADO_ENC} value={e.estado} /></td><td className="small">{dataHora(e.criado_em)}</td></tr>)}</tbody></table></div>
        <Pager pagina={data.pagina} limite={data.limite} total={data.total} onPage={(page) => setF({ ...f, page })} /></>)}</div>
      {aberta && <Detalhe id={aberta} onClose={() => setAberta(null)} onChange={reload} />}
    </>
  );
}
