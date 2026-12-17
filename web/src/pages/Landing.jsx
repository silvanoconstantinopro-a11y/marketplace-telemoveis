import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import QRCode from 'qrcode';
import { useAuth } from '../auth.jsx';
import { useInfo, DemoBar } from '../info.jsx';
import { Ico, LogoMark } from '../icons.jsx';
import './landing.css';

const FUNCIONALIDADES = [
  ['shield', 'Lojas verificadas', 'Cada loja é validada pela administração antes de vender. Compra com confiança.'],
  ['card', 'Multicaixa Express', 'Pague com o método que já usa. A encomenda só avança depois da confirmação do pagamento.'],
  ['truck', 'Entrega por província', 'Cada loja define zonas, prazos e taxas. Vê o custo total antes de confirmar.'],
  ['refresh', 'Novos, usados e recondicionados', 'Equipamentos com garantia indicada, estado do aparelho e fotografias reais.'],
  ['bell', 'Acompanhamento em tempo real', 'Notificações quando a encomenda é paga, preparada, enviada e entregue.'],
  ['lock', 'Dados protegidos', 'Palavras-passe cifradas, sessões seguras e stock reservado durante o pagamento.'],
];
const PASSOS = [
  ['1', 'Escolha o telemóvel', 'Pesquise por marca, preço, estado ou província e compare ofertas de várias lojas.'],
  ['2', 'Pague com segurança', 'Confirme a morada, veja a taxa de entrega e pague por Multicaixa Express.'],
  ['3', 'Receba em casa', 'A loja prepara e envia. Acompanhe cada passo na aplicação.'],
];

function useQr(texto) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(texto, { margin: 1, width: 360, errorCorrectionLevel: 'M', color: { dark: '#0b2f35', light: '#ffffff' } })
      .then((u) => vivo && setSrc(u)).catch(() => vivo && setSrc(''));
    return () => { vivo = false; };
  }, [texto]);
  return src;
}

function Telemovel({ src, alt, className }) {
  return (
    <div className={`lp-phone ${className || ''}`}>
      <div className="lp-phone-screen"><img src={src} alt={alt} width="390" height="844" loading="lazy" /></div>
    </div>
  );
}

function Download() {
  const { android, web_app, pronto } = useInfo();
  const [aba, setAba] = useState('android');
  const origem = window.location.origin;
  const urlApk = `${origem}/download/app.apk`;
  const urlWeb = `${origem}/app/`;
  const qr = useQr(aba === 'android' && android.disponivel ? urlApk : urlWeb);

  return (
    <section id="baixar" className="lp-section lp-download">
      <div className="lp-wrap">
        <div className="lp-section-head">
          <span className="lp-eyebrow">Aplicação móvel</span>
          <h2>Leve o marketplace no bolso</h2>
          <p>Descarregue a aplicação para Android ou use já a versão no navegador, que também pode ser instalada no ecrã principal.</p>
        </div>

        <div className="lp-dl-card">
          <div className="lp-dl-main">
            <div className="lp-tabs" role="tablist" aria-label="Forma de instalação">
              <button role="tab" aria-selected={aba === 'android'} className={aba === 'android' ? 'on' : ''} onClick={() => setAba('android')}><Ico n="android" /> Android (APK)</button>
              <button role="tab" aria-selected={aba === 'web'} className={aba === 'web' ? 'on' : ''} onClick={() => setAba('web')}><Ico n="globe" /> iPhone e navegador</button>
            </div>

            {aba === 'android' ? (
              <div className="lp-dl-body" role="tabpanel">
                {android.disponivel ? (
                  <a className="btn accent lg" href="/download/app.apk" download>
                    <Ico n="download" size={20} /> Descarregar para Android{android.tamanho_mb ? ` · ${android.tamanho_mb} MB` : ''}
                  </a>
                ) : (
                  <>
                    <button className="btn accent lg" disabled aria-disabled="true"><Ico n="download" size={20} /> Descarregar para Android</button>
                    <p className="lp-note">{pronto ? 'O ficheiro APK ainda não foi publicado neste servidor. Enquanto isso, abra a versão no navegador.' : 'A verificar disponibilidade…'}</p>
                  </>
                )}
                <ol className="lp-steps">
                  <li>Toque em <b>Descarregar</b> e abra o ficheiro quando terminar.</li>
                  <li>Se o Android pedir, permita <b>“Instalar aplicações desta origem”</b> para o navegador.</li>
                  <li>Abra a aplicação <b>Telemóveis</b>, crie a conta e compre.</li>
                </ol>
              </div>
            ) : (
              <div className="lp-dl-body" role="tabpanel">
                {web_app.disponivel ? (
                  <a className="btn accent lg" href="/app/"><Ico n="phone" size={20} /> Abrir a aplicação agora</a>
                ) : (
                  <>
                    <button className="btn accent lg" disabled aria-disabled="true"><Ico n="phone" size={20} /> Abrir a aplicação agora</button>
                    <p className="lp-note">{pronto ? 'A versão web da aplicação ainda não foi publicada neste servidor.' : 'A verificar disponibilidade…'}</p>
                  </>
                )}
                <ol className="lp-steps">
                  <li><b>iPhone (Safari):</b> toque em <b>Partilhar</b> e depois em <b>Adicionar ao ecrã principal</b>.</li>
                  <li><b>Android (Chrome):</b> menu ⋮ e <b>Instalar aplicação</b>.</li>
                  <li>O ícone fica no telemóvel e abre em ecrã inteiro, como qualquer aplicação.</li>
                </ol>
              </div>
            )}
          </div>

          <div className="lp-qr" aria-label="Código QR para abrir no telemóvel">
            <div className="lp-qr-box">{qr ? <img src={qr} alt="Código QR de instalação" width="180" height="180" /> : <div className="lp-qr-skel" />}</div>
            <strong>Aponte a câmara</strong>
            <span>Abra no seu telemóvel lendo o código</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const { demo, web_app } = useInfo();
  const { hash } = useLocation();
  const painel = user ? (user.papel === 'admin' ? '/admin' : '/loja') : '/login';

  useEffect(() => {
    if (hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    else window.scrollTo(0, 0);
  }, [hash]);
  useEffect(() => { document.title = 'Marketplace de Telemóveis – Compre em lojas de Angola'; }, []);

  return (
    <div className="lp">
      <DemoBar />
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <Link to="/" className="lp-logo" aria-label="Marketplace de Telemóveis – início"><span className="brand-mark"><LogoMark /></span><span>Telemóveis<b>.ao</b></span></Link>
          <nav className="lp-links" aria-label="Principal">
            <a href="#como">Como funciona</a><a href="#funcionalidades">Vantagens</a><a href="#lojas">Para lojas</a>
          </nav>
          <div className="row">
            <Link className="btn ghost sm lp-hide-sm" to={painel}>{user ? 'O meu painel' : 'Entrar'}</Link>
            <a className="btn sm" href="#baixar"><Ico n="download" size={16} /> Baixar app</a>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-wrap lp-hero-in">
            <div className="lp-hero-text">
              <span className="lp-pill"><Ico n="star" size={14} /> Lojas verificadas em todo o país</span>
              <h1>O seu próximo telemóvel, <span className="lp-grad">entregue em Angola.</span></h1>
              <p>Compare ofertas de lojas locais, pague com Multicaixa Express e acompanhe a encomenda do pagamento à entrega.</p>
              <div className="lp-cta">
                <a className="btn accent lg" href="#baixar"><Ico n="download" size={20} /> Baixar a aplicação</a>
                {web_app.disponivel
                  ? <a className="btn lg lp-btn-light" href="/app/"><Ico n="globe" size={20} /> Abrir no navegador</a>
                  : <Link className="btn lg lp-btn-light" to="/registo-loja"><Ico n="store" size={20} /> Vender na plataforma</Link>}
              </div>
              <ul className="lp-trust">
                <li><Ico n="check" size={16} /> Pagamento confirmado antes do envio</li>
                <li><Ico n="check" size={16} /> Garantia indicada em cada anúncio</li>
                {demo && <li><Ico n="check" size={16} /> Versão de demonstração</li>}
              </ul>
            </div>
            <div className="lp-hero-art" aria-hidden={false}>
              <Telemovel src="/screens/explorar.webp" alt="Ecrã Explorar da aplicação" className="p3" />
              <Telemovel src="/screens/produto.webp" alt="Ecrã de produto da aplicação" className="p2" />
              <Telemovel src="/screens/home.webp" alt="Ecrã inicial da aplicação" className="p1" />
            </div>
          </div>
        </section>

        <section className="lp-stats" aria-label="Em números">
          <div className="lp-wrap lp-stats-in">
            <div><strong>21</strong><span>províncias com entrega</span></div>
            <div><strong>Multicaixa</strong><span>Express integrado</span></div>
            <div><strong>3 estados</strong><span>novo, usado e recondicionado</span></div>
            <div><strong>100%</strong><span>lojas validadas</span></div>
          </div>
        </section>

        <section id="funcionalidades" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Vantagens</span>
              <h2>Pensado para comprar e vender com confiança</h2>
              <p>Tudo o que precisa num só sítio, sem conversas soltas no WhatsApp.</p>
            </div>
            <div className="lp-features">
              {FUNCIONALIDADES.map(([ic, t, d]) => (
                <article key={t} className="lp-feature"><span className="lp-feature-ico"><Ico n={ic} size={22} /></span><h3>{t}</h3><p>{d}</p></article>
              ))}
            </div>
          </div>
        </section>

        <section id="como" className="lp-section lp-alt">
          <div className="lp-wrap">
            <div className="lp-section-head"><span className="lp-eyebrow">Como funciona</span><h2>Três passos até ao seu novo telemóvel</h2></div>
            <div className="lp-steps-row">
              {PASSOS.map(([n, t, d]) => (<article key={n} className="lp-step"><span className="lp-step-n">{n}</span><h3>{t}</h3><p>{d}</p></article>))}
            </div>
          </div>
        </section>

        <Download />

        <section id="lojas" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-stores">
              <div>
                <span className="lp-eyebrow light">Para lojas</span>
                <h2>Venda os seus telemóveis a todo o país</h2>
                <p>Registe a loja, publique produtos com fotografias, defina zonas de entrega e receba encomendas já pagas. Controle stock, comissões e relatórios num painel simples.</p>
                <ul className="lp-checks">
                  <li><Ico n="check" size={18} /> Catálogo e stock sempre actualizados</li>
                  <li><Ico n="check" size={18} /> Encomendas só chegam depois de pagas</li>
                  <li><Ico n="check" size={18} /> Relatórios de vendas e comissões</li>
                </ul>
                <div className="lp-cta">
                  <Link className="btn accent lg" to="/registo-loja"><Ico n="store" size={20} /> Registar a minha loja</Link>
                  <Link className="btn lg lp-btn-light" to={painel}>{user ? 'Ir para o painel' : 'Já tenho conta'}</Link>
                </div>
              </div>
              <div className="lp-stores-art" aria-hidden="true">
                <div className="lp-mini"><span>Vendas hoje</span><b>1 245 000 Kz</b><div className="lp-spark">{[30, 48, 36, 62, 54, 78, 90].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div></div>
                <div className="lp-mini sm"><span>Encomendas pagas</span><b>18</b></div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-in">
          <span className="lp-logo dark"><span className="brand-mark"><LogoMark /></span><span>Telemóveis<b>.ao</b></span></span>
          <span className="muted small">Projecto de fim de curso · {new Date().getFullYear()}</span>
          <nav className="row wrap small"><Link to="/login">Entrar</Link><Link to="/registo-loja">Registar loja</Link><a href="#baixar">Baixar app</a></nav>
        </div>
      </footer>
    </div>
  );
}
