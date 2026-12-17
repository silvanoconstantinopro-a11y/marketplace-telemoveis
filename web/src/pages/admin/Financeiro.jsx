import { useState } from 'react';
import { api } from '../../api.js';
import { Badge, Bars, Empty, Field, Loading, PageHead, Stat, useAsync, useToast, qs } from '../../ui.jsx';
import { ESTADO_PAG, dataHora, kz } from '../../format.js';

function Pagamentos() {
  const { data, loading } = useAsync(() => api.get('/admin/pagamentos?limit=100'));
  if (loading) return <Loading />;
  return <div className="card flush">{!data.length ? <Empty title="Sem pagamentos" /> : <div className="table-wrap"><table><thead><tr><th>Pedido</th><th>Cliente</th><th className="right">Valor</th><th>Método</th><th>Estado</th><th>Data</th></tr></thead>
    <tbody>{data.map((p) => <tr key={p.id}><td><b>{p.pedido}</b></td><td>{p.cliente}</td><td className="right num">{kz(p.valor)}</td><td className="small">Multicaixa Express {p.simulado && <span className="badge warn">simulado</span>}</td><td><Badge map={ESTADO_PAG} value={p.estado} /></td><td className="small">{dataHora(p.pago_em || p.criado_em)}</td></tr>)}</tbody></table></div>}</div>;
}
function Comissoes() {
  const toast = useToast(); const [sel, setSel] = useState([]);
  const { data, loading, reload } = useAsync(() => api.get('/admin/comissoes'));
  if (loading) return <Loading />;
  const liquidar = async () => { await api.post('/admin/comissoes/liquidar', { ids: sel }); toast('Comissões marcadas como liquidadas.'); setSel([]); reload(); };
  const pend = data.filter((c) => c.estado === 'pendente');
  return (<div className="stack"><div className="row between"><span className="muted">{pend.length} pendente(s) · {kz(pend.reduce((s, c) => s + c.valor_comissao, 0))}</span><button className="btn" disabled={!sel.length} onClick={liquidar}>Liquidar {sel.length || ''} seleccionada(s)</button></div>
    <div className="card flush">{!data.length ? <Empty title="Sem comissões" /> : <div className="table-wrap"><table><thead><tr><th></th><th>Encomenda</th><th>Loja</th><th className="right">Venda</th><th className="right">Comissão</th><th className="right">A pagar à loja</th><th>Estado</th></tr></thead>
      <tbody>{data.map((c) => <tr key={c.id}><td>{c.estado === 'pendente' && <input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} aria-label="Seleccionar" />}</td><td className="small">{c.encomenda}</td><td>{c.loja}</td><td className="right num">{kz(c.valor_venda)}</td><td className="right num">{kz(c.valor_comissao)} <span className="muted small">({c.percentagem}%)</span></td><td className="right num">{kz(c.valor_liquido)}</td><td><span className={`badge ${c.estado === 'liquidada' ? 'ok' : c.estado === 'anulada' ? 'bad' : 'warn'}`}>{c.estado}</span></td></tr>)}</tbody></table></div>}</div></div>);
}
function Relatorio() {
  const hoje = new Date().toISOString().slice(0, 10); const ini = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const [r, setR] = useState({ de: ini, ate: hoje });
  const { data, loading } = useAsync(() => api.get(`/admin/relatorios/financeiro${qs(r)}`), [r]);
  return (<div className="stack"><div className="toolbar"><Field label="De"><input type="date" value={r.de} onChange={(e) => setR({ ...r, de: e.target.value })} /></Field><Field label="Até"><input type="date" value={r.ate} onChange={(e) => setR({ ...r, ate: e.target.value })} /></Field></div>
    {loading && !data ? <Loading /> : data && <>
      <div className="grid g3"><Stat label="Encomendas pagas" value={data.totais.encomendas} /><Stat label="Volume de vendas" value={data.totais.gmv} money /><Stat label="Receita da plataforma (comissões)" value={data.totais.comissoes} money /></div>
      <div className="card"><div className="card-title"><h2>Vendas por dia</h2></div><Bars data={data.dias} x="dia" y="gmv" format={kz} /></div>
      <div className="grid g2">
        <div className="card"><h2 style={{ marginBottom: 10 }}>Por loja</h2><table><thead><tr><th>Loja</th><th className="right">Vendas</th><th className="right">Comissão</th><th className="right">A pagar</th></tr></thead><tbody>{data.por_loja.map((l) => <tr key={l.id}><td>{l.nome}</td><td className="right num">{kz(l.vendas)}</td><td className="right num">{kz(l.comissoes)}</td><td className="right num">{kz(l.a_pagar_loja)}</td></tr>)}</tbody></table></div>
        <div className="card"><h2 style={{ marginBottom: 10 }}>Por província de entrega</h2><table><thead><tr><th>Província</th><th className="right">Encomendas</th><th className="right">Vendas</th></tr></thead><tbody>{data.por_provincia.map((p) => <tr key={p.provincia}><td>{p.provincia}</td><td className="right num">{p.encomendas}</td><td className="right num">{kz(p.vendas)}</td></tr>)}</tbody></table></div>
      </div></>}</div>);
}
export default function Financeiro() {
  const [tab, setTab] = useState('pagamentos');
  return (<><PageHead title="Pagamentos e comissões" sub="Pagamentos recebidos, comissões da plataforma e relatórios financeiros." />
    <div className="tabs">{[['pagamentos', 'Pagamentos'], ['comissoes', 'Comissões'], ['relatorio', 'Relatório financeiro']].map(([k, t]) => <button key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{t}</button>)}</div>
    {tab === 'pagamentos' && <Pagamentos />}{tab === 'comissoes' && <Comissoes />}{tab === 'relatorio' && <Relatorio />}</>);
}
