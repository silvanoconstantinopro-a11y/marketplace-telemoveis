import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { Field, ImageUploader, Loading, PageHead, useAsync, useForm, useToast } from '../../ui.jsx';

const vazio = { marca_id: '', categoria_id: '', modelo: '', nome: '', descricao: '', preco: '', preco_promocional: '', stock: 0, stock_minimo: 3, cor: '', ram_gb: '', armazenamento_gb: '', estado_equipamento: 'novo', garantia_meses: 0, codigo_interno: '', video_url: '' };
const specsToText = (o) => Object.entries(o || {}).map(([k, v]) => `${k}: ${v}`).join('\n');
const textToSpecs = (t) => Object.fromEntries(t.split('\n').map((l) => l.split(':')).filter((p) => p.length >= 2 && p[0].trim()).map((p) => [p[0].trim(), p.slice(1).join(':').trim()]));

export default function ProdutoForm() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast();
  const { v, set, setV, errors, fail } = useForm(vazio);
  const [imagens, setImagens] = useState([]); const [specs, setSpecs] = useState(''); const [busy, setBusy] = useState(false);
  const refs = useAsync(async () => ({ marcas: await api.get('/catalog/brands'), categorias: await api.get('/catalog/categories') }));
  const prod = useAsync(async () => (id ? api.get(`/loja/produtos/${id}`) : null), [id]);
  useEffect(() => {
    const p = prod.data; if (!p) return;
    setV({ ...vazio, ...Object.fromEntries(Object.keys(vazio).map((k) => [k, p[k] ?? ''])) });
    setImagens(p.imagens || []); setSpecs(specsToText(p.especificacoes));
  }, [prod.data]);
  if (refs.loading || prod.loading) return <Loading />;

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    const n = (x) => (x === '' || x == null ? null : Number(x));
    const body = { ...v, marca_id: Number(v.marca_id), categoria_id: n(v.categoria_id), preco: Number(v.preco), preco_promocional: n(v.preco_promocional),
      ram_gb: n(v.ram_gb), armazenamento_gb: n(v.armazenamento_gb), stock: Number(v.stock), stock_minimo: Number(v.stock_minimo), garantia_meses: Number(v.garantia_meses),
      codigo_interno: v.codigo_interno || null, video_url: v.video_url || null, especificacoes: textToSpecs(specs), imagens };
    try {
      if (id) await api.put(`/loja/produtos/${id}`, body); else await api.post('/loja/produtos', body);
      toast(id ? 'Produto actualizado.' : 'Produto criado.'); nav('/loja/produtos');
    } catch (err) { toast(err.message, 'bad'); fail(err); } finally { setBusy(false); }
  };
  return (
    <form className="stack" onSubmit={submit} style={{ maxWidth: 860 }}>
      <PageHead title={id ? 'Editar produto' : 'Novo produto'} sub={id ? 'As alterações de preço e fotografias aparecem de imediato na aplicação.' : 'Fica visível na aplicação depois de publicado conforme as regras da plataforma.'} />
      <div className="card form-grid">
        <Field label="Marca" error={errors.marca_id}><select required value={v.marca_id} onChange={set('marca_id')}><option value="">Seleccione…</option>{refs.data.marcas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></Field>
        <Field label="Categoria"><select value={v.categoria_id} onChange={set('categoria_id')}><option value="">—</option>{refs.data.categorias.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></Field>
        <Field label="Modelo" error={errors.modelo}><input required value={v.modelo} onChange={set('modelo')} placeholder="Galaxy A15" /></Field>
        <Field label="Nome do produto" error={errors.nome}><input required value={v.nome} onChange={set('nome')} placeholder="Samsung Galaxy A15 128GB" /></Field>
        <Field label="Descrição" full><textarea value={v.descricao} onChange={set('descricao')} /></Field>
      </div>
      <div className="card form-grid">
        <Field label="Preço de venda (Kz)" error={errors.preco}><input required type="number" min="1" value={v.preco} onChange={set('preco')} /></Field>
        <Field label="Preço promocional (Kz)" error={errors.preco_promocional} hint="Deixe vazio se não houver promoção"><input type="number" min="1" value={v.preco_promocional} onChange={set('preco_promocional')} /></Field>
        {!id && <Field label="Stock inicial"><input type="number" min="0" value={v.stock} onChange={set('stock')} /></Field>}
        <Field label="Alerta de stock baixo (unidades)"><input type="number" min="0" value={v.stock_minimo} onChange={set('stock_minimo')} /></Field>
        {id && <p className="muted small full">O stock altera-se na lista de produtos, em “Stock”, para ficar registado no histórico.</p>}
      </div>
      <div className="card form-grid">
        <Field label="Cor"><input value={v.cor} onChange={set('cor')} /></Field>
        <Field label="Estado do equipamento"><select value={v.estado_equipamento} onChange={set('estado_equipamento')}><option value="novo">Novo</option><option value="usado">Usado</option><option value="recondicionado">Recondicionado</option></select></Field>
        <Field label="Memória RAM (GB)"><input type="number" min="1" value={v.ram_gb} onChange={set('ram_gb')} /></Field>
        <Field label="Armazenamento (GB)"><input type="number" min="1" value={v.armazenamento_gb} onChange={set('armazenamento_gb')} /></Field>
        <Field label="Garantia (meses)"><input type="number" min="0" value={v.garantia_meses} onChange={set('garantia_meses')} /></Field>
        <Field label="Código interno" error={errors.codigo_interno}><input value={v.codigo_interno} onChange={set('codigo_interno')} /></Field>
        <Field label="Características técnicas" full hint="Uma por linha, no formato “Nome: valor”. Ex.: Ecrã: 6.5 polegadas"><textarea value={specs} onChange={(e) => setSpecs(e.target.value)} /></Field>
        <Field label="Vídeo (ligação, opcional)" full><input value={v.video_url} onChange={set('video_url')} /></Field>
      </div>
      <div className="card"><Field label="Fotografias"><ImageUploader value={imagens} onChange={setImagens} max={8} /></Field></div>
      <div className="row"><button className="btn" disabled={busy}>{busy ? 'A guardar…' : 'Guardar produto'}</button><button type="button" className="btn ghost" onClick={() => nav('/loja/produtos')}>Cancelar</button></div>
    </form>
  );
}
