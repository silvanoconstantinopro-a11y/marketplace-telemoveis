import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Field, ImageUploader, LocationPicker, useForm } from '../ui.jsx';
import { Ico } from '../icons.jsx';
import { DemoBar } from '../info.jsx';

export default function RegisterStore() {
  const { registarLoja } = useAuth();
  const { v, set, setV, errors, fail } = useForm({ nome: '', responsavel: '', nif: '', telefone: '', email: '', senha: '', provincia_id: '', municipio_id: '', comuna_id: '', endereco: '', descricao: '' });
  const [logo, setLogo] = useState([]); const [foto, setFoto] = useState([]); const [docs, setDocs] = useState([]);
  const [erro, setErro] = useState(''); const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault(); setErro(''); setBusy(true);
    try {
      await registarLoja({ ...v, nif: v.nif || null, comuna_id: v.comuna_id || null, logo_url: logo[0] || null, foto_url: foto[0] || null, documentos: docs });
    } catch (err) { setErro(err.message); fail(err); } finally { setBusy(false); }
  };
  return (
    <>
    <DemoBar />
    <div className="auth-form" style={{ minHeight: '100vh', alignItems: 'flex-start' }}>
      <form className="box stack" style={{ width: 'min(760px,100%)' }} onSubmit={submit}>
        <Link to="/" className="link-back"><Ico n="arrow" size={16} style={{ transform: 'scaleX(-1)' }} />Voltar ao início</Link>
        <div><h1>Registar a minha loja</h1><p className="muted">Depois do registo, o administrador valida os dados. Só então pode publicar produtos.</p></div>
        {erro && <div className="alert-box bad" role="alert">{erro}</div>}
        <div className="card form-grid">
          <Field label="Nome da loja" error={errors.nome}><input required value={v.nome} onChange={set('nome')} /></Field>
          <Field label="Nome do responsável" error={errors.responsavel}><input required value={v.responsavel} onChange={set('responsavel')} /></Field>
          <Field label="NIF" hint="Quando aplicável"><input value={v.nif} onChange={set('nif')} /></Field>
          <Field label="Telefone" error={errors.telefone} hint="Ex.: 923456789"><input required value={v.telefone} onChange={set('telefone')} inputMode="tel" /></Field>
          <Field label="E-mail (para entrar)" error={errors.email}><input type="email" required value={v.email} onChange={set('email')} /></Field>
          <Field label="Palavra-passe" error={errors.senha} hint="Mínimo de 8 caracteres"><input type="password" required minLength={8} value={v.senha} onChange={set('senha')} autoComplete="new-password" /></Field>
        </div>
        <div className="card stack">
          <h2>Localização</h2>
          <div className="form-grid"><LocationPicker value={v} onChange={setV} errors={errors} />
            <Field label="Endereço" full error={errors.endereco}><input required value={v.endereco} onChange={set('endereco')} placeholder="Rua, bairro, ponto de referência" /></Field></div>
        </div>
        <div className="card stack">
          <h2>Apresentação</h2>
          <Field label="Descrição comercial"><textarea value={v.descricao} onChange={set('descricao')} /></Field>
          <Field label="Logótipo"><ImageUploader publico value={logo} onChange={setLogo} max={1} /></Field>
          <Field label="Fotografia da loja"><ImageUploader publico value={foto} onChange={setFoto} max={1} /></Field>
          <Field label="Documentos de validação" hint="Alvará, NIF ou outro documento (fotografia ou digitalização em imagem)"><ImageUploader publico value={docs} onChange={setDocs} max={3} /></Field>
        </div>
        <button className="btn lg" disabled={busy}>{busy ? 'A enviar…' : 'Enviar registo'}</button>
        <p className="muted small">Já tem conta? <Link to="/login">Entrar</Link></p>
      </form>
    </div>
    </>
  );
}
