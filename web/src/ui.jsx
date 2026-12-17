import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, media } from './api.js';
import { kz } from './format.js';
import { optimizarImagem } from './image.js';

/* ---------- Toasts ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((msg, tipo = 'ok') => {
    const id = Math.random();
    setItems((s) => [...s, { id, msg, tipo }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{items.map((t) => <div key={t.id} className={`toast ${t.tipo === 'bad' ? 'bad' : ''}`}>{t.msg}</div>)}</div>
    </ToastCtx.Provider>
  );
}

/* ---------- Dados ---------- */
export function useAsync(fn, deps = []) {
  const [state, set] = useState({ data: null, loading: true, error: null });
  const fnRef = useRef(fn); fnRef.current = fn;
  const reload = useCallback(async () => {
    set((s) => ({ ...s, loading: true, error: null }));
    try { set({ data: await fnRef.current(), loading: false, error: null }); }
    catch (e) { set({ data: null, loading: false, error: e.message }); }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, deps);
  return { ...state, reload };
}
export const qs = (o) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null) p.set(k, v); }); const s = p.toString(); return s ? `?${s}` : ''; };

/* ---------- Básicos ---------- */
export const Badge = ({ map, value }) => { const [t, c] = map[value] || [value, 'neutral']; return <span className={`badge ${c}`}>{t}</span>; };
export const Stat = ({ label, value, alert, money }) => (
  <div className={`stat ${alert ? 'alert' : ''}`}><div className="l">{label}</div><div className="v">{money ? kz(value) : new Intl.NumberFormat('pt-AO').format(Number(value || 0))}</div></div>
);
export const PageHead = ({ title, sub, children }) => (
  <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="row wrap">{children}</div></div>
);
export const Empty = ({ title, children }) => <div className="empty"><strong>{title}</strong>{children}</div>;
export const Loading = () => <div className="empty">A carregar…</div>;
export const ErrorBox = ({ error, onRetry }) => (
  <div className="alert-box bad">{error} {onRetry && <button className="btn sm ghost" onClick={onRetry}>Tentar de novo</button>}</div>
);
export function Field({ label, hint, error, full, children }) {
  return <div className={`field ${full ? 'full' : ''}`}><label>{label}</label>{children}{hint && !error && <span className="hint">{hint}</span>}{error && <span className="err">{error}</span>}</div>;
}
export function Modal({ title, onClose, wide, children, footer }) {
  useEffect(() => { const h = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-title"><h2>{title}</h2><button className="btn sm ghost" onClick={onClose} aria-label="Fechar">Fechar</button></div>
        {children}
        {footer && <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>{footer}</div>}
      </div>
    </div>
  );
}
export function Pager({ pagina, limite, total, onPage }) {
  const paginas = Math.max(1, Math.ceil(Number(total) / limite));
  return (
    <div className="pager"><span>{total} resultado(s) · página {pagina} de {paginas}</span>
      <span className="row"><button className="btn sm ghost" disabled={pagina <= 1} onClick={() => onPage(pagina - 1)}>Anterior</button>
        <button className="btn sm ghost" disabled={pagina >= paginas} onClick={() => onPage(pagina + 1)}>Seguinte</button></span></div>
  );
}
export function Bars({ data, x, y, format = (v) => v }) {
  const max = Math.max(1, ...data.map((d) => Number(d[y])));
  return (
    <div>
      <div className="bars">{data.map((d) => <div key={d[x]} className="b" style={{ height: `${(Number(d[y]) / max) * 100}%` }} title={`${d[x]}: ${format(d[y])}`} />)}</div>
      <div className="bars-x"><span>{data[0]?.[x]?.slice(5)}</span><span>{data[data.length - 1]?.[x]?.slice(5)}</span></div>
    </div>
  );
}
export const Thumb = ({ src }) => (src ? <img className="thumb" src={media(src)} alt="" loading="lazy" /> : <div className="thumb" />);

/* ---------- Localização em cascata: província → município → comuna ---------- */
export function LocationPicker({ value, onChange, withComuna = true, optionalMunicipio = false, errors = {} }) {
  const [provs, setProvs] = useState([]); const [muns, setMuns] = useState([]); const [coms, setComs] = useState([]);
  useEffect(() => { api.get('/locations/provincias').then(setProvs); }, []);
  useEffect(() => { setMuns([]); if (value.provincia_id) api.get(`/locations/provincias/${value.provincia_id}/municipios`).then(setMuns); }, [value.provincia_id]);
  useEffect(() => { setComs([]); if (withComuna && value.municipio_id) api.get(`/locations/municipios/${value.municipio_id}/comunas`).then(setComs); }, [value.municipio_id, withComuna]);
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <>
      <Field label="Província" error={errors.provincia_id}>
        <select value={value.provincia_id || ''} onChange={(e) => set({ provincia_id: e.target.value, municipio_id: '', comuna_id: '' })}>
          <option value="">Seleccione…</option>{provs.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select></Field>
      <Field label={optionalMunicipio ? 'Município (opcional)' : 'Município'} error={errors.municipio_id}>
        <select value={value.municipio_id || ''} disabled={!value.provincia_id} onChange={(e) => set({ municipio_id: e.target.value, comuna_id: '' })}>
          <option value="">{optionalMunicipio ? 'Toda a província' : 'Seleccione…'}</option>{muns.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select></Field>
      {withComuna && (
        <Field label="Comuna" hint={value.municipio_id && !coms.length ? 'Este município não tem comunas.' : ''} error={errors.comuna_id}>
          <select value={value.comuna_id || ''} disabled={!coms.length} onChange={(e) => set({ comuna_id: e.target.value })}>
            <option value="">{coms.length ? 'Seleccione…' : '—'}</option>{coms.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select></Field>
      )}
    </>
  );
}

/* ---------- Upload de imagens ---------- */
export function ImageUploader({ value = [], onChange, max = 6, publico = false }) {
  const toast = useToast(); const [busy, setBusy] = useState(false);
  const add = async (files) => {
    setBusy(true);
    try {
      const urls = [];
      for (const f of Array.from(files).slice(0, max - value.length)) urls.push((await api.upload(await optimizarImagem(f), publico)).url);
      onChange([...value, ...urls]);
    } catch (e) { toast(e.message, 'bad'); } finally { setBusy(false); }
  };
  return (
    <div className="stack sm">
      <div className="img-list">
        {value.map((u, i) => <div className="img-item" key={u + i}><img src={media(u)} alt={`Imagem ${i + 1}`} /><button type="button" aria-label="Remover imagem" onClick={() => onChange(value.filter((_, j) => j !== i))}>×</button></div>)}
      </div>
      {value.length < max && <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={(e) => add(e.target.files)} />}
      <span className="hint muted small">{busy ? 'A enviar…' : `JPG, PNG ou WEBP (reduzidas automaticamente). A primeira imagem é a principal (${value.length}/${max}).`}</span>
    </div>
  );
}

export function useForm(initial) {
  const [v, setV] = useState(initial); const [errors, setErrors] = useState({});
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const fail = (err) => { const m = {}; (err.campos || []).forEach((c) => { m[c.campo] = c.mensagem; }); setErrors(m); };
  return { v, setV, set, errors, setErrors, fail };
}
