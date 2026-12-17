import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useInfo, DemoBar } from '../info.jsx';
import { Ico, LogoMark } from '../icons.jsx';
import { Field } from '../ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const { demo } = useInfo();
  const [email, setEmail] = useState(''); const [senha, setSenha] = useState('');
  const [erro, setErro] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErro(''); setBusy(true);
    try { await login(email, senha); } catch (err) { setErro(err.message); } finally { setBusy(false); }
  };
  return (
    <>
      <DemoBar />
      <div className="auth">
        <section className="auth-art">
          <Link to="/" className="brand" style={{ textDecoration: 'none', fontSize: 18 }}><span className="brand-mark"><LogoMark /></span>Marketplace de Telemóveis</Link>
          <div><h1>Venda os seus telemóveis a todo o país.</h1><p>Publique produtos, controle o stock e receba encomendas pagas por Multicaixa Express, tudo num só painel.</p></div>
          <span className="muted small">Luanda · Benguela · Huambo · Huíla · 21 províncias</span>
        </section>
        <section className="auth-form">
          <form className="box stack" onSubmit={submit}>
            <Link to="/" className="link-back"><Ico n="arrow" size={16} style={{ transform: 'scaleX(-1)' }} />Voltar ao início</Link>
            <div><h1>Entrar</h1><p className="muted">Acesso para lojas e administradores.</p></div>
            {erro && <div className="alert-box bad" role="alert">{erro}</div>}
            <Field label="E-mail"><input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="loja@exemplo.ao" /></Field>
            <Field label="Palavra-passe"><input type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" placeholder="••••••••" /></Field>
            <button className="btn lg" disabled={busy}>{busy ? 'A entrar…' : 'Entrar'}</button>
            {demo && (
              <div className="demo-hint">
                <b>Demonstração:</b> use a loja de exemplo{' '}
                <button type="button" onClick={() => { setEmail('loja1@demo.ao'); setSenha('Demo@123'); }}>preencher dados</button>
              </div>
            )}
            <p className="muted small">Ainda não tem loja na plataforma? <Link to="/registo-loja">Registar a minha loja</Link></p>
          </form>
        </section>
      </div>
    </>
  );
}
