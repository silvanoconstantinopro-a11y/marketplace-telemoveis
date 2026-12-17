import { useState } from 'react';
import { api } from '../../api.js';
import { Empty, Field, LocationPicker, Loading, PageHead, useAsync, useToast } from '../../ui.jsx';
import { kz } from '../../format.js';

export default function Zonas() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(() => api.get('/loja/zonas'));
  const [v, setV] = useState({ provincia_id: '', municipio_id: '', taxa: 1500, prazo_dias: 2 });
  const add = async (e) => {
    e.preventDefault();
    try { await api.post('/loja/zonas', { provincia_id: Number(v.provincia_id), municipio_id: v.municipio_id ? Number(v.municipio_id) : null, taxa: Number(v.taxa), prazo_dias: Number(v.prazo_dias) }); toast('Zona adicionada.'); reload(); }
    catch (err) { toast(err.message, 'bad'); }
  };
  const del = async (id) => { await api.del(`/loja/zonas/${id}`); reload(); };
  return (
    <>
      <PageHead title="Zonas de entrega" sub="Defina onde entrega, quanto cobra e em quantos dias. Sem zonas, aplica-se a taxa padrão da plataforma." />
      <form className="card form-grid" onSubmit={add} style={{ marginBottom: 16 }}>
        <LocationPicker value={v} onChange={setV} withComuna={false} optionalMunicipio />
        <Field label="Taxa de entrega (Kz)"><input type="number" min="0" value={v.taxa} onChange={(e) => setV({ ...v, taxa: e.target.value })} /></Field>
        <Field label="Prazo (dias)"><input type="number" min="0" value={v.prazo_dias} onChange={(e) => setV({ ...v, prazo_dias: e.target.value })} /></Field>
        <div className="full"><button className="btn" disabled={!v.provincia_id}>Adicionar zona</button></div>
      </form>
      <div className="card flush">{loading ? <Loading /> : !data.length ? <Empty title="Sem zonas definidas">A loja aplica a taxa padrão em todo o país.</Empty> :
        <table><thead><tr><th>Província</th><th>Município</th><th className="right">Taxa</th><th className="right">Prazo</th><th></th></tr></thead>
          <tbody>{data.map((z) => <tr key={z.id}><td>{z.provincia}</td><td>{z.municipio || <span className="muted">Toda a província</span>}</td><td className="right num">{kz(z.taxa)}</td><td className="right num">{z.prazo_dias} dia(s)</td><td className="right"><button className="btn sm ghost" onClick={() => del(z.id)}>Remover</button></td></tr>)}</tbody></table>}</div>
      <p className="muted small">Se definir zonas, a loja só vende para as zonas listadas. Um município específico tem prioridade sobre “toda a província”.</p>
    </>
  );
}
