import { useState } from 'react';
import { api } from '../../api.js';
import { Empty, Field, Loading, PageHead, useAsync, useToast } from '../../ui.jsx';

export default function Localizacoes() {
  const toast = useToast();
  const provs = useAsync(() => api.get('/locations/provincias'));
  const [prov, setProv] = useState(''); const [mun, setMun] = useState('');
  const muns = useAsync(async () => (prov ? api.get(`/locations/provincias/${prov}/municipios`) : []), [prov]);
  const coms = useAsync(async () => (mun ? api.get(`/locations/municipios/${mun}/comunas`) : []), [mun]);
  const [novoMun, setNovoMun] = useState(''); const [novaCom, setNovaCom] = useState('');
  const run = async (fn, ok, reloadFn) => { try { await fn(); toast(ok); reloadFn(); } catch (e) { toast(e.message, 'bad'); } };
  const renomear = (tipo, item, reloadFn) => { const nome = prompt('Novo nome:', item.nome); if (nome && nome !== item.nome) run(() => api.put(`/admin/localizacoes/${tipo}/${item.id}`, { nome }), 'Nome actualizado.', reloadFn); };
  if (provs.loading) return <Loading />;
  return (
    <>
      <PageHead title="Localizações" sub="Províncias, municípios e comunas usadas em lojas, entregas e filtros. Valide a lista com o Diário da República." />
      <div className="grid g3" style={{ alignItems: 'start' }}>
        <div className="card"><h2 style={{ marginBottom: 10 }}>Províncias ({provs.data.length})</h2>
          <div className="stack sm">{provs.data.map((p) => <button key={p.id} className={`btn sm ${prov == p.id ? '' : 'ghost'}`} style={{ justifyContent: 'space-between' }} onClick={() => { setProv(p.id); setMun(''); }}>{p.nome}<span style={{ fontWeight: 500 }}>{p.capital}</span></button>)}</div></div>
        <div className="card"><h2 style={{ marginBottom: 10 }}>Municípios {prov && `(${muns.data?.length || 0})`}</h2>
          {!prov ? <Empty title="Escolha uma província" /> : <div className="stack sm">
            <div className="row"><input placeholder="Novo município" value={novoMun} onChange={(e) => setNovoMun(e.target.value)} /><button className="btn sm" disabled={!novoMun} onClick={() => run(() => api.post('/admin/localizacoes/municipios', { provincia_id: Number(prov), nome: novoMun }), 'Município adicionado.', () => { setNovoMun(''); muns.reload(); })}>Adicionar</button></div>
            <div style={{ maxHeight: 460, overflowY: 'auto' }} className="stack sm">{(muns.data || []).map((m) => <div key={m.id} className="row between"><button className={`btn sm ${mun == m.id ? '' : 'ghost'}`} style={{ flex: 1, justifyContent: 'flex-start' }} onClick={() => setMun(m.id)}>{m.nome}</button><button className="btn sm ghost" onClick={() => renomear('municipios', m, muns.reload)}>Editar</button></div>)}</div></div>}</div>
        <div className="card"><h2 style={{ marginBottom: 10 }}>Comunas {mun && `(${coms.data?.length || 0})`}</h2>
          {!mun ? <Empty title="Escolha um município" /> : <div className="stack sm">
            <div className="row"><input placeholder="Nova comuna" value={novaCom} onChange={(e) => setNovaCom(e.target.value)} /><button className="btn sm" disabled={!novaCom} onClick={() => run(() => api.post('/admin/localizacoes/comunas', { municipio_id: Number(mun), nome: novaCom }), 'Comuna adicionada.', () => { setNovaCom(''); coms.reload(); })}>Adicionar</button></div>
            {!(coms.data || []).length && <p className="muted small">Este município não tem comunas registadas.</p>}
            {(coms.data || []).map((c) => <div key={c.id} className="row between"><span>{c.nome}</span><span><button className="btn sm ghost" onClick={() => renomear('comunas', c, coms.reload)}>Editar</button> <button className="btn sm ghost" onClick={() => run(() => api.del(`/admin/localizacoes/comunas/${c.id}`), 'Comuna removida.', coms.reload)}>Remover</button></span></div>)}</div>}</div>
      </div>
    </>
  );
}
