import { useState } from 'react';
import { api } from '../../api.js';
import { Bars, Empty, ErrorBox, Field, Loading, PageHead, Stat, useAsync, useToast, qs } from '../../ui.jsx';
import { kz } from '../../format.js';

export default function Relatorios() {
  const hoje = new Date().toISOString().slice(0, 10); const ini = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  const [r, setR] = useState({ de: ini, ate: hoje });
  const { data, loading, error, reload } = useAsync(() => api.get(`/loja/relatorios/vendas${qs(r)}`), [r]);
  const com = useAsync(() => api.get('/loja/comissoes'));
  return (
    <>
      <PageHead title="Relatórios comerciais" sub="Vendas pagas no período seleccionado." />
      <div className="toolbar"><Field label="De"><input type="date" value={r.de} onChange={(e) => setR({ ...r, de: e.target.value })} /></Field><Field label="Até"><input type="date" value={r.ate} onChange={(e) => setR({ ...r, ate: e.target.value })} /></Field></div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data ? <Loading /> : data && (
        <div className="stack">
          <div className="grid g3"><Stat label="Encomendas pagas" value={data.totais.encomendas} /><Stat label="Receita" value={data.totais.receita} money /><Stat label="Ticket médio" value={data.totais.ticket_medio} money /></div>
          <div className="card"><div className="card-title"><h2>Receita por dia</h2></div><Bars data={data.dias} x="dia" y="receita" format={kz} /></div>
          <div className="grid g2">
            <div className="card"><h2 style={{ marginBottom: 10 }}>Produtos mais vendidos</h2>{!data.top_produtos.length ? <p className="muted">Sem vendas no período.</p> :
              <table><thead><tr><th>Produto</th><th className="right">Unid.</th><th className="right">Receita</th></tr></thead><tbody>{data.top_produtos.map((p) => <tr key={p.produto_id}><td>{p.nome}</td><td className="right num">{p.unidades}</td><td className="right num">{kz(p.receita)}</td></tr>)}</tbody></table>}</div>
            <div className="card"><h2 style={{ marginBottom: 10 }}>Comissões da plataforma</h2>{!com.data?.length ? <p className="muted">Sem comissões ainda.</p> :
              <div className="table-wrap" style={{ maxHeight: 300 }}><table><thead><tr><th>Encomenda</th><th className="right">Comissão</th><th className="right">Líquido</th><th>Estado</th></tr></thead>
                <tbody>{com.data.slice(0, 30).map((c) => <tr key={c.id}><td className="small">{c.encomenda_codigo}</td><td className="right num">{kz(c.valor_comissao)} <span className="muted small">({c.percentagem}%)</span></td><td className="right num">{kz(c.valor_liquido)}</td><td><span className={`badge ${c.estado === 'liquidada' ? 'ok' : c.estado === 'anulada' ? 'bad' : 'warn'}`}>{c.estado}</span></td></tr>)}</tbody></table></div>}</div>
          </div>
        </div>)}
    </>
  );
}
