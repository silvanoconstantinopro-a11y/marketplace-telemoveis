import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Badge, Field, ImageUploader, LocationPicker, Loading, PageHead, useAsync, useForm, useToast } from '../../ui.jsx';
import { ESTADO_LOJA } from '../../format.js';

export default function Perfil() {
  const toast = useToast();
  const { data, loading } = useAsync(() => api.get('/loja/perfil'));
  const { v, set, setV, errors, fail } = useForm({});
  const [logo, setLogo] = useState([]); const [foto, setFoto] = useState([]);
  useEffect(() => { if (data) { setV({ ...data, nif: data.nif || '', comuna_id: data.comuna_id || '' }); setLogo(data.logo_url ? [data.logo_url] : []); setFoto(data.foto_url ? [data.foto_url] : []); } }, [data]);
  if (loading || !v.nome) return <Loading />;
  const save = async (e) => {
    e.preventDefault();
    try {
      await api.put('/loja/perfil', { nome: v.nome, responsavel: v.responsavel, telefone: v.telefone, email: v.email, nif: v.nif || null, endereco: v.endereco, descricao: v.descricao || null,
        logo_url: logo[0] ? logo[0].replace(/^https?:\/\/[^/]+/, '') : null, foto_url: foto[0] ? foto[0].replace(/^https?:\/\/[^/]+/, '') : null,
        provincia_id: Number(v.provincia_id), municipio_id: Number(v.municipio_id), comuna_id: v.comuna_id ? Number(v.comuna_id) : null });
      toast('Perfil guardado.');
    } catch (err) { toast(err.message, 'bad'); fail(err); }
  };
  return (
    <form className="stack" onSubmit={save} style={{ maxWidth: 860 }}>
      <PageHead title="Perfil da loja" sub={`Plano ${data.plano || '–'} · comissão ${data.comissao_efectiva ?? '–'}%`}><Badge map={ESTADO_LOJA} value={data.estado} /></PageHead>
      {data.motivo_estado && <div className="alert-box">{data.motivo_estado}</div>}
      <div className="card form-grid">
        <Field label="Nome da loja" error={errors.nome}><input required value={v.nome} onChange={set('nome')} /></Field>
        <Field label="Responsável"><input required value={v.responsavel} onChange={set('responsavel')} /></Field>
        <Field label="NIF"><input value={v.nif} onChange={set('nif')} /></Field>
        <Field label="Telefone" error={errors.telefone}><input required value={v.telefone} onChange={set('telefone')} /></Field>
        <Field label="E-mail de contacto"><input type="email" required value={v.email} onChange={set('email')} /></Field>
        <LocationPicker value={v} onChange={setV} errors={errors} />
        <Field label="Endereço" full><input required value={v.endereco} onChange={set('endereco')} /></Field>
        <Field label="Descrição comercial" full><textarea value={v.descricao || ''} onChange={set('descricao')} /></Field>
        <Field label="Logótipo"><ImageUploader value={logo} onChange={setLogo} max={1} /></Field>
        <Field label="Fotografia da loja"><ImageUploader value={foto} onChange={setFoto} max={1} /></Field>
      </div>
      <div><button className="btn">Guardar alterações</button></div>
    </form>
  );
}
