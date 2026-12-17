import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Badge, ErrorBox, Loading, PageHead, Stat, useAsync } from '../../ui.jsx';
import { ESTADO_ENC } from '../../format.js';

export default function Dashboard() {
  const { data: d, loading, error, reload } = useAsync(() => api.get('/loja/dashboard'));
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <>
      <PageHead title="Resumo da loja" sub="Estado do seu negócio neste momento.">
        <Link className="btn" to="/loja/produtos/novo">Novo produto</Link>
      </PageHead>
      {d.loja_estado !== 'aprovada' && (
        <div className="alert-box" style={{ marginBottom: 16 }}>
          {d.loja_estado === 'pendente' ? 'A sua loja aguarda aprovação do administrador. Ainda não pode publicar produtos.' : `A sua loja está ${d.loja_estado}. Contacte o suporte.`}
        </div>
      )}
      <div className="grid g4">
        <Stat label="Produtos" value={d.produtos} />
        <Stat label="Stock disponível" value={d.stock_disponivel} />
        <Stat label="Encomendas recebidas" value={d.encomendas} />
        <Stat label="Vendas concluídas" value={d.vendas} />
        <Stat label="Receita (pagas)" value={d.receita} money />
        <Stat label="Líquido após comissões" value={d.liquido} money />
        <Stat label="Stock baixo" value={d.stock_baixo} alert={d.stock_baixo > 0} />
        <Stat label="Produtos esgotados" value={d.esgotados} alert={d.esgotados > 0} />
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card"><div className="card-title"><h2>Encomendas por estado</h2><Link to="/loja/encomendas">Ver todas</Link></div>
          {Object.keys(d.encomendas_por_estado).length === 0 ? <p className="muted">Ainda sem encomendas.</p> :
            <table><tbody>{Object.entries(d.encomendas_por_estado).map(([k, n]) => <tr key={k}><td><Badge map={ESTADO_ENC} value={k} /></td><td className="right num">{n}</td></tr>)}</tbody></table>}
        </div>
        <div className="card"><div className="card-title"><h2>Para fazer</h2></div>
          <ul style={{ margin: 0, paddingLeft: 18 }} className="stack sm">
            <li>{d.encomendas_por_estado.paga || 0} encomenda(s) paga(s) à espera de preparação</li>
            <li>{d.por_aprovar} produto(s) à espera de aprovação</li>
            <li>{d.stock_baixo} produto(s) com stock baixo e {d.esgotados} esgotado(s)</li>
          </ul>
        </div>
      </div>
    </>
  );
}
