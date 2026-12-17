import { useState } from 'react';
import { api } from '../../api.js';
import { Badge, Empty, Loading, PageHead, Pager, Thumb, useAsync, useToast, qs } from '../../ui.jsx';
import { ESTADO_PUB, kz } from '../../format.js';

export default function Produtos() {
  const toast = useToast();
  const [f, setF] = useState({ publicacao: 'pendente', q: '', page: 1 });
  const { data, loading, reload } = useAsync(() => api.get(`/admin/produtos${qs({ ...f, limit: 15 })}`), [f]);
  const decidir = async (p, publicacao) => {
    let motivo;
    if (publicacao === 'rejeitado') { motivo = prompt('Motivo da rejeição:'); if (!motivo) return; }
    try { await api.put(`/admin/produtos/${p.id}/publicacao`, { publicacao, motivo }); toast(publicacao === 'publicado' ? 'Produto publicado.' : 'Produto rejeitado.'); reload(); } catch (e) { toast(e.message, 'bad'); }
  };
  const destaque = async (p) => { await api.put(`/admin/produtos/${p.id}/destaque`, { destaque: !p.destaque }); reload(); };
  return (
    <>
      <PageHead title="Produtos" sub="Aprove os produtos das lojas antes de aparecerem na aplicação (configurável em Configurações)." />
      <div className="toolbar"><input placeholder="Pesquisar produto" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} />
        <select value={f.publicacao} onChange={(e) => setF({ ...f, publicacao: e.target.value, page: 1 })}><option value="">Todos</option>{Object.entries(ESTADO_PUB).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select></div>
      <div className="card flush">{loading && !data ? <Loading /> : !data?.itens.length ? <Empty title="Nada para mostrar">Sem produtos neste estado.</Empty> : (<>
        <div className="table-wrap"><table><thead><tr><th></th><th>Produto</th><th>Loja</th><th className="right">Preço</th><th className="right">Stock</th><th>Estado</th><th></th></tr></thead>
          <tbody>{data.itens.map((p) => <tr key={p.id}><td><Thumb src={p.imagem} /></td><td><b>{p.nome}</b><div className="muted small">{p.marca} · {p.estado_equipamento}</div></td><td className="small">{p.loja_nome}</td>
            <td className="right num">{kz(p.preco_final)}</td><td className="right num">{p.stock}</td><td><Badge map={ESTADO_PUB} value={p.publicacao} />{p.destaque && <> <span className="badge info">Destaque</span></>}</td>
            <td className="right"><div className="row" style={{ justifyContent: 'flex-end' }}>
              {p.publicacao !== 'publicado' && <button className="btn sm" onClick={() => decidir(p, 'publicado')}>Publicar</button>}
              {p.publicacao !== 'rejeitado' && <button className="btn sm ghost" onClick={() => decidir(p, 'rejeitado')}>Rejeitar</button>}
              {p.publicacao === 'publicado' && <button className="btn sm ghost" onClick={() => destaque(p)}>{p.destaque ? 'Tirar destaque' : 'Destacar'}</button>}</div></td></tr>)}</tbody></table></div>
        <Pager pagina={data.pagina} limite={data.limite} total={data.total} onPage={(page) => setF({ ...f, page })} /></>)}</div>
    </>
  );
}
