import { useState } from 'react';
import { api, media } from '../../api.js';
import { Empty, Field, ImageUploader, Loading, Modal, PageHead, useAsync, useToast } from '../../ui.jsx';
import { kz } from '../../format.js';

/* Tabela CRUD genérica. campos: [{k, label, type, options?}] */
function Crud({ path, campos, colunas, vazio, titulo }) {
  const toast = useToast();
  const { data, loading, reload } = useAsync(() => api.get(`/admin/${path}`));
  const [edit, setEdit] = useState(null);
  const guardar = async () => {
    const body = {};
    campos.forEach((c) => {
      const raw = edit[c.k];
      body[c.k] = c.type === 'bool' ? !!raw : c.type === 'number' ? (raw === '' || raw == null ? null : Number(raw)) : c.type === 'image' ? (raw || null) : (raw === '' ? null : raw);
    });
    try { if (edit.id) await api.put(`/admin/${path}/${edit.id}`, body); else await api.post(`/admin/${path}`, body); toast('Guardado.'); setEdit(null); reload(); }
    catch (e) { toast(e.message, 'bad'); }
  };
  const apagar = async (r) => { if (!confirm('Eliminar este registo?')) return; try { await api.del(`/admin/${path}/${r.id}`); reload(); } catch (e) { toast(e.message, 'bad'); } };
  if (loading) return <Loading />;
  return (
    <div className="stack">
      <div><button className="btn" onClick={() => setEdit({ ...vazio })}>Adicionar</button></div>
      <div className="card flush">{!data.length ? <Empty title={`Sem ${titulo}`} /> : <div className="table-wrap"><table>
        <thead><tr>{colunas.map((c) => <th key={c.k}>{c.label}</th>)}<th></th></tr></thead>
        <tbody>{data.map((r) => <tr key={r.id}>{colunas.map((c) => <td key={c.k}>{c.render ? c.render(r[c.k], r) : String(r[c.k] ?? '–')}</td>)}
          <td className="right"><button className="btn sm ghost" onClick={() => setEdit(r)}>Editar</button> <button className="btn sm ghost" onClick={() => apagar(r)}>Eliminar</button></td></tr>)}</tbody></table></div>}</div>
      {edit && <Modal title={edit.id ? 'Editar' : 'Adicionar'} onClose={() => setEdit(null)} footer={<><button className="btn ghost" onClick={() => setEdit(null)}>Cancelar</button><button className="btn" onClick={guardar}>Guardar</button></>}>
        <div className="form-grid">{campos.map((c) => (
          <Field key={c.k} label={c.label} full={c.full}>
            {c.type === 'bool' ? <input type="checkbox" checked={!!edit[c.k]} onChange={(e) => setEdit({ ...edit, [c.k]: e.target.checked })} />
              : c.type === 'image' ? <ImageUploader value={edit[c.k] ? [edit[c.k]] : []} onChange={(v) => setEdit({ ...edit, [c.k]: v[0]?.replace(/^https?:\/\/[^/]+/, '') || '' })} max={1} />
              : <input type={c.type === 'number' ? 'number' : 'text'} step="any" value={edit[c.k] ?? ''} onChange={(e) => setEdit({ ...edit, [c.k]: e.target.value })} />}
          </Field>))}</div></Modal>}
    </div>
  );
}
const sim = (v) => (v ? 'Sim' : 'Não');
const TABS = {
  marcas: <Crud path="marcas" titulo="marcas" vazio={{ nome: '', popular: false, ativo: true }} campos={[{ k: 'nome', label: 'Nome' }, { k: 'logo_url', label: 'Logótipo', type: 'image' }, { k: 'popular', label: 'Marca popular', type: 'bool' }, { k: 'ativo', label: 'Activa', type: 'bool' }]}
    colunas={[{ k: 'nome', label: 'Marca' }, { k: 'popular', label: 'Popular', render: sim }, { k: 'ativo', label: 'Activa', render: sim }]} />,
  categorias: <Crud path="categorias" titulo="categorias" vazio={{ nome: '', ativo: true }} campos={[{ k: 'nome', label: 'Nome' }, { k: 'ativo', label: 'Activa', type: 'bool' }]} colunas={[{ k: 'nome', label: 'Categoria' }, { k: 'ativo', label: 'Activa', render: sim }]} />,
  planos: <Crud path="planos" titulo="planos" vazio={{ nome: '', mensalidade: 0, comissao_pct: 5, ativo: true }} campos={[{ k: 'nome', label: 'Nome' }, { k: 'mensalidade', label: 'Mensalidade (Kz)', type: 'number' }, { k: 'comissao_pct', label: 'Comissão (%)', type: 'number' }, { k: 'max_produtos', label: 'Máx. de produtos (vazio = sem limite)', type: 'number' }, { k: 'descricao', label: 'Descrição', full: true }, { k: 'ativo', label: 'Activo', type: 'bool' }]}
    colunas={[{ k: 'nome', label: 'Plano' }, { k: 'mensalidade', label: 'Mensalidade', render: kz }, { k: 'comissao_pct', label: 'Comissão', render: (v) => `${v}%` }, { k: 'max_produtos', label: 'Máx. produtos', render: (v) => v ?? 'Sem limite' }]} />,
  banners: <Crud path="banners" titulo="banners" vazio={{ titulo: '', ordem: 0, ativo: true }} campos={[{ k: 'titulo', label: 'Título' }, { k: 'subtitulo', label: 'Subtítulo' }, { k: 'imagem_url', label: 'Imagem', type: 'image', full: true }, { k: 'produto_id', label: 'ID do produto ligado (opcional)', type: 'number' }, { k: 'ordem', label: 'Ordem', type: 'number' }, { k: 'ativo', label: 'Activo', type: 'bool' }]}
    colunas={[{ k: 'imagem_url', label: '', render: (v) => v ? <img className="thumb" src={media(v)} alt="" /> : null }, { k: 'titulo', label: 'Título' }, { k: 'ordem', label: 'Ordem' }, { k: 'ativo', label: 'Activo', render: sim }]} />,
};
export default function Catalogo() {
  const [tab, setTab] = useState('marcas');
  return (<><PageHead title="Marcas, planos e banners" sub="Dados de apoio ao catálogo e à vida comercial da plataforma." />
    <div className="tabs">{[['marcas', 'Marcas'], ['categorias', 'Categorias'], ['planos', 'Planos comerciais'], ['banners', 'Banners da página inicial']].map(([k, t]) => <button key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{t}</button>)}</div>
    <div key={tab}>{TABS[tab]}</div></>);
}
