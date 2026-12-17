import { Platform, StyleSheet, useWindowDimensions } from 'react-native';

export const MAXW = 480; // largura máxima da app (na versão web ela fica centrada, como num telemóvel)

export const C = {
  ink: '#0f172a', slate: '#64748b', mute: '#94a3b8', paper: '#f4f6fa', surface: '#ffffff', line: '#e5e9f0',
  primary: '#0f766e', primaryDark: '#0b4f4a', primarySoft: '#d8f1ed',
  accent: '#f59e0b', accentSoft: '#fef3c7', accentInk: '#3b2600',
  ok: '#15803d', okSoft: '#dcfce7', bad: '#dc2626', badSoft: '#fee2e2', dark: '#0b1f2a',
};

export const kz = (n) => `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(Number(n || 0))} Kz`;

/** Sombra suave, igual em Android, iOS e web. */
export const shadow = (nivel = 1) => Platform.select({
  web: { boxShadow: nivel === 1 ? '0 1px 2px rgba(15,23,42,.05), 0 6px 18px rgba(15,23,42,.06)' : '0 10px 34px rgba(15,23,42,.16)' },
  default: { shadowColor: '#0f172a', shadowOpacity: nivel === 1 ? 0.08 : 0.18, shadowRadius: nivel === 1 ? 12 : 22, shadowOffset: { width: 0, height: nivel === 1 ? 4 : 10 }, elevation: nivel === 1 ? 2 : 9 },
});

/** Largura útil do ecrã (limitada a MAXW na web). */
export function useW() {
  const { width } = useWindowDimensions();
  return Math.min(width, MAXW);
}

export const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.paper },
  pad: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
  h2: { fontSize: 18, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  h3: { fontSize: 15, fontWeight: '700', color: C.ink },
  text: { fontSize: 15, color: C.ink, lineHeight: 21 },
  muted: { fontSize: 13, color: C.slate },
  card: { backgroundColor: C.surface, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16, ...shadow(1) },
  input: { backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.ink, ...Platform.select({ web: { outlineStyle: 'none' }, default: {} }) },
  inputFocus: { borderColor: C.primary },
  label: { fontSize: 13, fontWeight: '700', color: C.ink, marginBottom: 6 },
  err: { color: C.bad, fontSize: 13, fontWeight: '600', marginTop: 4 },
});
