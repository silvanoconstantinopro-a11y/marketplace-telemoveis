import { useState } from 'react';
import { api, media } from '../../api.js';
import { Badge, Empty, Field, Loading, Modal, PageHead, useAsync, useToast, qs } from '../../ui.jsx';
import { ESTADO_LOJA, data as dt, kz } from '../../format.js';

function Detalhe({ id, onClose, onChange }) {
  const toast = useToast();
  const { data: l, loading } = useAsync(() => api.get(`/admin/lojas/${id}`), [id]);
  const planos = useAsync(() => api.get('/admin/planos'));
  const [motivo, setMotivo] = useState(''); const [plano, setPlano] = useState(null); const [com, setCom] = useState(null);
  const estado = async (e) => {
    try { await api.put(`/admin/lojas/${id}/estado`, { estado: e, motivo: motivo || undefined }); toast('Estado da loja actualizado.'); onChange(); onClose(); } catch (err) { toast(err.message, 'bad'); }
  };
  const comercial = async () => {
    try { await api.put(`/admin/lojas/${id}/comercial`, { plano_id: (plano ?? l.plano_id) || null, comissao_pct: (com ?? l.comissao_pct) === '' ? null : (com ?? l.comissao_pct) }); toast('Condições comerciais guardadas.'); onChange(); } catch (err) { toast(err.message, 'bad'); }
  };
  return (
    <Modal title={l?.nome || 'Loja'} onClose={onClose} wide>
      {loading || !l ? <Loading /> : (
        <div className="stack">
          <div className="row wrap between"><Badge map={ESTADO_LOJA} value={l.estado} /><span className="muted small">Registada em {dt(l.criado_em)}</span></div>
          <div className="grid g2">
            <dl className="kv"><dt>Responsável</dt><dd>{l.responsavel}</dd><dt>NIF</dt><dd>{l.nif || '–'}</dd><dt>Telefone</dt><dd>{l.telefone}</dd><dt>E-mail</dt><dd>{l.email}</dd>
              <dt>Localização</dt><dd>{[l.provincia, l.municipio, l.comuna].filter(Boolean).join(' › ')}</dd><dt>Endereço</dt><dd>{l.endereco}</dd><dt>Descrição</dt><dd>{l.descricao || '–'}</dd></dl>
            <div className="stack sm">{l.logo_url && <img src={media(l.logo_url)} alt="Logótipo" style={{ maxWidth: 120, borderRadius: 8 }} />}{l.foto_url && <img src={media(l.foto_url)} alt="Loja" style={{ maxWidth: '100%', borderRadius: 8 }} />}
              {l.documentos?.length > 0 && <div><b className="small">Documentos</b><div className="row wrap">{l.documentos.map((d) => <a key={d} href={media(d)} target="_blank" rel="noreferrer">Abrir documento</a>)}</div></div>}</div>
          </div>
          <div className="card stack sm"><h3>Condições comerciais</h3>
            <div className="form-grid"><Field label="Plano"><select value={plano ?? l.plano_id ?? ''} onChange={(e) => setPlano(e.target.value)}><option value="">Sem plano</option>{(planos.data || []).map((p) => <option key={p.id} value={p.id}>{p.nome} · {kz(p.mensalidade)} · {p.comissao_pct}%</option>)}</select></Field>
              <Field label="Comissão própria (%)" hint="Vazio = usa a do plano"><input type="number" min="0" max="100" step="0.1" value={com ?? l.comissao_pct ?? ''} onChange={(e) => setCom(e.target.value)} /></Field></div>
            <div><button className="btn ghost" onClick={comercial}>Guardar condições</button></div></div>
          <div className="card stack sm"><h3>Decisão</h3><Field label="Motivo" hint="Obrigatório para rejeitar ou suspender"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Field>
            <div className="row wrap">{l.estado !== 'aprovada' && <button className="btn" onClick={() => estado('aprovada')}>Aprovar loja</button>}
              {l.estado === 'pendente' && <button className="btn danger" onClick={() => estado('rejeitada')}>Rejeitar</button>}
              {l.estado === 'aprovada' && <button className="btn danger" onClick={() => estado('suspensa')}>Suspender</button>}</div></div>
        </div>)}
    </Modal>
  );
}

export default function Lojas() {
  const [f, setF] = useState({ estado: '', q: '' }); const [aberta, setAberta] = useState(null);
  const { data, loading, reload } = useAsync(() => api.get(`/admin/lojas${qs(f)}`), [f]);
  return (
    <>
      <PageHead title="Lojas" sub="Aprovação, plano e comissão de cada loja." />
      <div className="toolbar"><input placeholder="Nome, responsável ou NIF" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option value="">Todos os estados</option>{Object.entries(ESTADO_LOJA).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select></div>
      <div className="card flush">{loading && !data ? <Loading /> : !data?.length ? <Empty title="Sem lojas" /> : <div className="table-wrap"><table>
        <thead><tr><th>Loja</th><th>Localização</th><th>Plano</th><th className="right">Produtos</th><th className="right">Vendas</th><th>Estado</th></tr></thead>
        <tbody>{data.map((l) => <tr key={l.id} className="click" onClick={() => setAberta(l.id)}><td><b>{l.nome}</b><div className="muted small">{l.responsavel} · {l.telefone}</div></td><td className="small">{l.municipio}, {l.provincia}</td>
          <td>{l.plano || '–'}{l.comissao_pct != null && <span className="muted small"> · {l.comissao_pct}%</span>}</td><td className="right num">{l.produtos}</td><td className="right num">{kz(l.vendas)}</td><td><Badge map={ESTADO_LOJA} value={l.estado} /></td></tr>)}</tbody></table></div>}</div>
      {aberta && <Detalhe id={aberta} onClose={() => setAberta(null)} onChange={reload} />}
    </>
  );
}
