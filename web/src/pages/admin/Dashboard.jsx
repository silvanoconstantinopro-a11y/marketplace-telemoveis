import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Bars, ErrorBox, Loading, PageHead, Stat, useAsync } from '../../ui.jsx';
import { kz } from '../../format.js';

export default function Dashboard() {
  const { data: d, loading, error, reload } = useAsync(() => api.get('/admin/dashboard'));
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <>
      <PageHead title="Resumo geral" sub="Visão de toda a plataforma." />
      <div className="grid g4">
        <Stat label="Lojas activas" value={d.lojas_activas} /><Stat label="Lojas por aprovar" value={d.lojas_pendentes} alert={d.lojas_pendentes > 0} />
        <Stat label="Clientes" value={d.clientes} /><Stat label="Produtos publicados" value={d.produtos_publicados} />
        <Stat label="Produtos por aprovar" value={d.produtos_pendentes} alert={d.produtos_pendentes > 0} /><Stat label="Reclamações abertas" value={d.reclamacoes_abertas} alert={d.reclamacoes_abertas > 0} />
        <Stat label="Volume de vendas" value={d.gmv} money /><Stat label="Comissões geradas" value={d.comissoes} money />
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card"><div className="card-title"><h2>Vendas nos últimos 14 dias</h2></div><Bars data={d.ultimos_14_dias} x="dia" y="gmv" format={kz} /></div>
        <div className="card"><h2 style={{ marginBottom: 10 }}>Pendente de acção</h2>
          <ul style={{ margin: 0, paddingLeft: 18 }} className="stack sm">
            <li><Link to="/admin/lojas">{d.lojas_pendentes} loja(s) a aprovar</Link></li>
            <li><Link to="/admin/produtos">{d.produtos_pendentes} produto(s) a aprovar</Link></li>
            <li><Link to="/admin/reclamacoes">{d.reclamacoes_abertas} reclamação(ões) abertas</Link></li>
            <li><Link to="/admin/financeiro">{kz(d.comissoes_pendentes)} em comissões por liquidar</Link></li>
          </ul></div>
      </div>
    </>
  );
}
