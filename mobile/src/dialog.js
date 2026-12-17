import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, MAXW, S, shadow } from './theme';

/* Caixas de diálogo e avisos rápidos (toast) iguais no Android, iOS e web
   (o Alert nativo não funciona no navegador). */
const Ctx = createContext(null);
export const useDialog = () => useContext(Ctx);

function DBtn({ b, onPress }) {
  const bg = b.kind === 'danger' ? C.bad : b.kind === 'primary' ? C.primary : 'transparent';
  const fg = b.kind === 'ghost' || !b.kind ? C.primary : '#fff';
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center', backgroundColor: bg, borderWidth: b.kind === 'ghost' || !b.kind ? 1.5 : 0, borderColor: C.line, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: b.kind === 'danger' || b.kind === 'primary' ? '#fff' : C.ink, fontWeight: '800', fontSize: 15 }}>{b.text}</Text>
    </Pressable>
  );
}

export function DialogProvider({ children }) {
  const [dlg, setDlg] = useState(null);
  const [toast, setToast] = useState(null);
  const resolver = useRef(null);
  const toastTimer = useRef(null);

  const choose = useCallback((titulo, msg, botoes) => new Promise((resolve) => {
    resolver.current = resolve;
    setDlg({ titulo, msg, botoes });
  }), []);
  const close = (value) => { setDlg(null); const r = resolver.current; resolver.current = null; if (r) r(value); };

  const api = useMemo(() => ({
    choose,
    alert: (titulo, msg) => choose(titulo, msg, [{ text: 'OK', kind: 'primary', value: true }]),
    confirm: (titulo, msg, { ok = 'Confirmar', cancel = 'Voltar', destructive = false } = {}) =>
      choose(titulo, msg, [{ text: cancel, kind: 'ghost', value: false }, { text: ok, kind: destructive ? 'danger' : 'primary', value: true }]),
    toast: (texto, action) => {
      clearTimeout(toastTimer.current);
      setToast({ texto, action });
      toastTimer.current = setTimeout(() => setToast(null), 4200);
    },
  }), [choose]);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  return (
    <Ctx.Provider value={api}>
      {children}
      {toast && (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 92, alignItems: 'center', paddingHorizontal: 16 }}>
          <View style={[{ maxWidth: MAXW - 32, width: '100%', backgroundColor: C.dark, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow(2)]}>
            <Ionicons name="checkmark-circle" size={20} color="#34d399" />
            <Text style={{ color: '#fff', flex: 1, fontWeight: '600' }}>{toast.texto}</Text>
            {toast.action && (
              <Pressable onPress={() => { setToast(null); toast.action.onPress(); }} hitSlop={8}>
                <Text style={{ color: C.accent, fontWeight: '800' }}>{toast.action.label}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      <Modal visible={!!dlg} transparent animationType="fade" onRequestClose={() => close(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,.5)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={[{ width: '100%', maxWidth: 380, backgroundColor: C.surface, borderRadius: 22, padding: 20 }, shadow(2)]}>
            <Text style={[S.h2, { marginBottom: dlg?.msg ? 6 : 14 }]}>{dlg?.titulo}</Text>
            {!!dlg?.msg && <Text style={[S.text, { color: C.slate, marginBottom: 18 }]}>{dlg.msg}</Text>}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {dlg?.botoes.map((b, i) => <DBtn key={i} b={b} onPress={() => close(b.value)} />)}
            </View>
          </View>
        </View>
      </Modal>
    </Ctx.Provider>
  );
}
