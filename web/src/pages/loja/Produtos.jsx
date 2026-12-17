import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Badge, Empty, ErrorBox, Field, Loading, Modal, PageHead, Pager, Thumb, useAsync, useToast, qs } from '../../ui.jsx';
import { ESTADO_PUB, dataHora, kz } from '../../format.js';

function StockModal({ produto, onClose, onDone }) {
  const toast = useToast();
  const [tipo, setTipo] = useState('entrada'); const [quantidade, setQuantidade] = useState(1); const [motivo, setMotivo] = useState('');
  const mov = useAsync(() => api.get(`/loja/produtos/${produto.id}/movimentos`), [produto.id]);
  const gravar = async () => {
    try { await api.post(`/loja/produtos/${produto.id}/stock`, { tipo, quantidade: Number(quantidade), motivo }); toast('Stock actualizado.'); setMotivo(''); mov.reload(); onDone(); }
    catch (e) { toast(e.message, 'bad'); }
  };
  return (
    <Modal title={`Stock · ${produto.nome}`} onClose={onClose} wide>
      <p className="muted">Em stock: <b>{produto.stock}</b> · reservado: <b>{produto.stock_reservado}</b> · disponível: <b>{produto.disponivel}</b></p>
      <div className="form-grid" style={{ margin: '12px 0' }}>
        <Field label="Movimento"><select value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="entrada">Entrada (+)</option><option value="saida">Saída (−)</option><option value="ajuste">Ajuste (definir quantidade total)</option></select></Field>
        <Field label={tipo === 'ajuste' ? 'Novo stock total' : 'Quantidade'}><input type="number" min="0" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} /></Field>
        <Field label="Motivo" full><input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: reposição do fornecedor, inventário, perda" /></Field>
      </div>
      <button className="btn" onClick={gravar}>Registar movimento</button>
      <h3 style={{ margin: '20px 0 8px' }}>Histórico</h3>
      <div className="card flush table-wrap"><table><thead><tr><th>Data</th><th>Tipo</th><th className="right">Qtd.</th><th className="right">Disponível depois</th><th>Motivo</th></tr></thead>
        <tbody>{(mov.data || []).map((m) => <tr key={m.id}><td className="small">{dataHora(m.criado_em)}</td><td>{m.tipo}</td><td className="right num">{m.quantidade}</td><td className="right num">{m.stock_depois}</td><td className="small muted">{m.motivo || (m.encomenda_codigo ? `Encomenda ${m.encomenda_codigo}` : '')}</td></tr>)}</tbody></table></div>
    </Modal>
  );
}

export default function Produtos() {
  const toast = useToast();
  const [f, setF] = useState({ q: '', publicacao: '', stock: '', page: 1 });
  const { data, loading, error, reload } = useAsync(() => api.get(`/loja/produtos${qs({ ...f, limit: 15 })}`), [f]);
  const [stockDe, setStockDe] = useState(null);
  const toggle = async (p) => { try { await api.patch(`/loja/produtos/${p.id}/ativo`, { ativo: !p.ativo }); reload(); } catch (e) { toast(e.message, 'bad'); } };
  const remover = async (p) => { if (!confirm(`Eliminar "${p.nome}"?`)) return; try { await api.del(`/loja/produtos/${p.id}`); toast('Produto eliminado.'); reload(); } catch (e) { toast(e.message, 'bad'); } };
  return (
    <>
      <PageHead title="Produtos" sub="Preços, fotografias e stock aparecem na aplicação assim que guardar."><Link className="btn" to="/loja/produtos/novo">Novo produto</Link></PageHead>
      <div className="toolbar">
        <input placeholder="Pesquisar por nome, modelo ou código" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} />
        <select value={f.publicacao} onChange={(e) => setF({ ...f, publicacao: e.target.value, page: 1 })}><option value="">Todos os estados</option><option value="publicado">Publicados</option><option value="pendente">Por aprovar</option><option value="rejeitado">Rejeitados</option></select>
        <select value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value, page: 1 })}><option value="">Todo o stock</option><option value="baixo">Stock baixo</option><option value="esgotado">Esgotados</option></select>
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      <div className="card flush">
        {loading && !data ? <Loading /> : !data?.itens.length ? <Empty title="Sem produtos">Crie o primeiro telemóvel para o ver na aplicação.</Empty> : (
          <>
            <div className="table-wrap"><table><thead><tr><th></th><th>Produto</th><th className="right">Preço</th><th className="right">Disponível</th><th>Publicação</th><th></th></tr></thead>
              <tbody>{data.itens.map((p) => (
                <tr key={p.id}><td><Thumb src={p.imagem} /></td>
                  <td><b>{p.nome}</b><div className="muted small">{p.marca} · {p.ram_gb || '–'}GB / {p.armazenamento_gb || '–'}GB · {p.estado_equipamento}{p.codigo_interno ? ` · ${p.codigo_interno}` : ''}</div></td>
                  <td className="right num">{p.preco_promocional ? <><s className="muted small">{kz(p.preco)}</s><br />{kz(p.preco_promocional)}</> : kz(p.preco)}</td>
                  <td className="right num"><span className={`badge ${p.disponivel <= 0 ? 'bad' : p.disponivel <= p.stock_minimo ? 'warn' : 'ok'}`}>{p.disponivel}</span></td>
                  <td><Badge map={ESTADO_PUB} value={p.publicacao} />{!p.ativo && <> <span className="badge">Desactivado</span></>}{p.motivo_rejeicao && <div className="small muted">{p.motivo_rejeicao}</div>}</td>
                  <td className="right"><div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button className="btn sm ghost" onClick={() => setStockDe(p)}>Stock</button>
                    <Link className="btn sm ghost" to={`/loja/produtos/${p.id}`}>Editar</Link>
                    <button className="btn sm ghost" onClick={() => toggle(p)}>{p.ativo ? 'Desactivar' : 'Activar'}</button>
                    <button className="btn sm ghost" onClick={() => remover(p)}>Eliminar</button></div></td></tr>))}</tbody></table></div>
            <Pager pagina={data.pagina} limite={data.limite} total={data.total} onPage={(page) => setF({ ...f, page })} />
          </>)}
      </div>
      {stockDe && <StockModal produto={stockDe} onClose={() => setStockDe(null)} onDone={reload} />}
    </>
  );
}
