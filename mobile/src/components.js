import React, { forwardRef, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, MAXW, S, kz, shadow } from './theme';
import { media } from './api';
import { useApp } from './state';
import { useDialog } from './dialog';

export const Icon = ({ name, size = 20, color = C.ink, style }) => <Ionicons name={name} size={size} color={color} style={style} />;

/* ---------- Botões ---------- */
export function Button({ title, onPress, kind = 'primary', loading, disabled, style, icon, small }) {
  const bg = { primary: C.primary, accent: C.accent, danger: C.bad, soft: C.primarySoft, ghost: 'transparent' }[kind];
  const fg = { primary: '#fff', accent: C.accentInk, danger: '#fff', soft: C.primary, ghost: C.primary }[kind];
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading}
      style={({ pressed }) => [{
        backgroundColor: bg, borderRadius: 14, paddingVertical: small ? 9 : 14, paddingHorizontal: small ? 14 : 20, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8,
        borderWidth: kind === 'ghost' ? 1.5 : 0, borderColor: C.line, opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
        ...(kind === 'primary' || kind === 'accent' ? shadow(1) : {}),
      }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {!!icon && <Ionicons name={icon} size={small ? 16 : 19} color={fg} />}
          <Text style={{ color: fg, fontWeight: '800', fontSize: small ? 13 : 15 }}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

/* ---------- Formulários ---------- */
export const Field = ({ label, error, children }) => (
  <View style={{ marginBottom: 14 }}>
    {!!label && <Text style={S.label}>{label}</Text>}
    {children}
    {!!error && <Text style={S.err}>{error}</Text>}
  </View>
);

// forwardRef: o ecrã Explorar precisa de focar o campo (resolve o aviso "Function components cannot be given refs").
export const Input = forwardRef(function Input({ style, onFocus, onBlur, ...p }, ref) {
  const [focus, setFocus] = useState(false);
  return (
    <TextInput ref={ref} placeholderTextColor={C.mute} {...p}
      onFocus={(e) => { setFocus(true); onFocus?.(e); }} onBlur={(e) => { setFocus(false); onBlur?.(e); }}
      style={[S.input, focus && S.inputFocus, style]} />
  );
});

export const SearchBox = forwardRef(function SearchBox({ style, ...p }, ref) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1.5, borderColor: C.line }, style]}>
      <Ionicons name="search" size={19} color={C.slate} />
      <TextInput ref={ref} placeholderTextColor={C.mute} returnKeyType="search" {...p}
        style={[{ flex: 1, paddingVertical: 12, paddingHorizontal: 8, fontSize: 15, color: C.ink }, Platform.select({ web: { outlineStyle: 'none' }, default: {} })]} />
      {!!p.value && <Pressable onPress={() => p.onChangeText?.('')} hitSlop={10}><Ionicons name="close-circle" size={18} color={C.mute} /></Pressable>}
    </View>
  );
});

/* ---------- Estados ---------- */
export function Loading({ texto }) {
  const [lento, setLento] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLento(true), 6000); return () => clearTimeout(t); }, []);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 }}>
      <ActivityIndicator size="large" color={C.primary} />
      {!!texto && <Text style={S.muted}>{texto}</Text>}
      {lento && <Text style={[S.muted, { textAlign: 'center', maxWidth: 280 }]}>A ligar ao servidor… se esteve parado, pode demorar até 1 minuto na primeira vez.</Text>}
    </View>
  );
}
export const Empty = ({ title, text, action, icon = 'file-tray-outline' }) => (
  <View style={{ alignItems: 'center', padding: 32 }}>
    <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
      <Ionicons name={icon} size={32} color={C.primary} />
    </View>
    <Text style={[S.h3, { textAlign: 'center', fontSize: 17 }]}>{title}</Text>
    {!!text && <Text style={[S.muted, { textAlign: 'center', marginTop: 5, maxWidth: 300 }]}>{text}</Text>}
    {action && <View style={{ marginTop: 18, alignSelf: 'stretch', alignItems: 'center' }}>{action}</View>}
  </View>
);
export const ErrorView = ({ message, onRetry }) => (
  <Empty icon="cloud-offline-outline" title="Não foi possível carregar" text={message} action={<Button title="Tentar de novo" onPress={onRetry} kind="soft" icon="refresh" />} />
);

/* ---------- Pequenos elementos ---------- */
export const Chip = ({ label, active, onPress, icon }) => (
  <Pressable onPress={onPress} style={({ pressed }) => ({
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, marginRight: 8,
    backgroundColor: active ? C.primary : C.surface, borderWidth: 1.5, borderColor: active ? C.primary : C.line, opacity: pressed ? 0.85 : 1,
  })}>
    {!!icon && <Ionicons name={icon} size={14} color={active ? '#fff' : C.slate} />}
    <Text style={{ color: active ? '#fff' : C.ink, fontWeight: '700', fontSize: 13 }}>{label}</Text>
  </Pressable>
);
export const Pill = ({ text, tone = 'neutral' }) => {
  const m = { ok: [C.okSoft, C.ok], bad: [C.badSoft, C.bad], warn: [C.accentSoft, '#92400e'], info: [C.primarySoft, C.primary], neutral: [C.line, C.slate] }[tone];
  return (
    <View style={{ backgroundColor: m[0], borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: m[1], fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
};
export const Photo = ({ uri, style }) => (uri
  ? <Image source={{ uri: media(uri) }} style={[{ backgroundColor: '#e8edf3' }, style]} resizeMode="cover" />
  : <View style={[{ backgroundColor: '#e8edf3', alignItems: 'center', justifyContent: 'center' }, style]}><Ionicons name="phone-portrait-outline" size={28} color={C.mute} /></View>);

/** Cabeçalho dos ecrãs com abas (respeita a área segura do telemóvel). */
export function ScreenHeader({ title, subtitle, right, children }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: C.paper }}>
      <View style={S.between}>
        <View style={{ flex: 1 }}>
          <Text style={S.h1}>{title}</Text>
          {!!subtitle && <Text style={[S.muted, { marginTop: 2 }]}>{subtitle}</Text>}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Price({ p, big }) {
  const desconto = p.em_promocao && p.preco > 0 ? Math.round((1 - p.preco_final / p.preco) * 100) : 0;
  return (
    <View>
      <View style={[S.row, { gap: 8, flexWrap: 'wrap' }]}>
        <Text style={{ fontSize: big ? 26 : 16, fontWeight: '800', color: C.ink, letterSpacing: -0.3 }}>{kz(p.preco_final)}</Text>
        {big && desconto > 0 && <Pill text={`-${desconto}%`} tone="warn" />}
      </View>
      {p.em_promocao && <Text style={{ fontSize: big ? 14 : 12, color: C.slate, textDecorationLine: 'line-through' }}>{kz(p.preco)}</Text>}
    </View>
  );
}

/** Botão de favorito (coração). Pede login se o cliente ainda não entrou. */
export function HeartButton({ id, size = 20, style }) {
  const { user, favoritos, toggleFav } = useApp();
  const navigation = useNavigation();
  const dialog = useDialog();
  const on = favoritos.includes(id);
  const press = async () => {
    if (!user) return navigation.navigate('Login');
    try { await toggleFav(id); } catch (e) { dialog.alert('Erro', e.message); }
  };
  return (
    <Pressable onPress={press} accessibilityLabel="Favorito" hitSlop={8}
      style={[{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.92)', alignItems: 'center', justifyContent: 'center' }, shadow(1), style]}>
      <Ionicons name={on ? 'heart' : 'heart-outline'} size={size} color={on ? C.bad : C.slate} />
    </Pressable>
  );
}

export function ProductCard({ p, onPress, width }) {
  const desconto = p.em_promocao && p.preco > 0 ? Math.round((1 - p.preco_final / p.preco) * 100) : 0;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width, marginRight: 0, backgroundColor: C.surface, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: C.line, opacity: pressed ? 0.92 : 1 }, shadow(1)]}>
      <View>
        <Photo uri={p.imagem} style={{ width: '100%', aspectRatio: 1 }} />
        <HeartButton id={p.id} size={18} style={{ position: 'absolute', top: 8, right: 8 }} />
        {desconto > 0 && p.em_stock && (
          <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: C.accent, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: C.accentInk }}>-{desconto}%</Text>
          </View>
        )}
        {!p.em_stock && (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,.72)', paddingVertical: 5 }}>
            <Text style={{ color: '#fff', textAlign: 'center', fontWeight: '800', fontSize: 12 }}>ESGOTADO</Text>
          </View>
        )}
      </View>
      <View style={{ padding: 12, gap: 3 }}>
        <Text style={{ fontSize: 11, color: C.slate, fontWeight: '700' }} numberOfLines={1}>{(p.loja_nome || '').toUpperCase()}</Text>
        <Text style={[S.h3, { minHeight: 38 }]} numberOfLines={2}>{p.nome}</Text>
        <Price p={p} />
        {p.estado_equipamento && p.estado_equipamento !== 'novo' && <View style={{ marginTop: 4 }}><Pill text={p.estado_equipamento} tone="info" /></View>}
      </View>
    </Pressable>
  );
}

export function Stepper({ value, onChange, max = 20 }) {
  const b = { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: C.paper, borderWidth: 1, borderColor: C.line };
  return (
    <View style={S.row}>
      <Pressable style={b} onPress={() => onChange(value - 1)} accessibilityLabel="Diminuir"><Ionicons name="remove" size={18} color={C.ink} /></Pressable>
      <Text style={{ width: 38, textAlign: 'center', fontWeight: '800', fontSize: 16, color: C.ink }}>{value}</Text>
      <Pressable style={[b, value >= max && { opacity: 0.35 }]} onPress={() => value < max && onChange(value + 1)} accessibilityLabel="Aumentar"><Ionicons name="add" size={18} color={C.ink} /></Pressable>
    </View>
  );
}

/* ---------- Painel deslizante (bottom sheet) ---------- */
export function Sheet({ visible, onClose, title, children, tall }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,.5)', justifyContent: 'flex-end', alignItems: 'center' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fechar" />
        <View style={{ width: '100%', maxWidth: MAXW, height: tall ? '90%' : undefined, maxHeight: '90%', backgroundColor: C.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingBottom: insets.bottom + 8, overflow: 'hidden' }}>
          <View style={{ alignItems: 'center', paddingTop: 8 }}><View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: C.line }} /></View>
          <View style={[S.between, { paddingHorizontal: 18, paddingVertical: 12 }]}>
            <Text style={S.h2}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Fechar"><Ionicons name="close" size={24} color={C.slate} /></Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

/* Selector em painel (província / município / comuna), com pesquisa quando a lista é grande */
export function SelectField({ label, value, options, onSelect, placeholder = 'Seleccionar', disabled, error }) {
  const [open, setOpen] = useState(false);
  const [busca, setBusca] = useState('');
  const cur = options.find((o) => String(o.id) === String(value));
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const lista = busca ? options.filter((o) => norm(o.nome).includes(norm(busca))) : options;
  const fechar = () => { setOpen(false); setBusca(''); };
  return (
    <Field label={label} error={error}>
      <Pressable disabled={disabled} onPress={() => setOpen(true)} style={[S.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: disabled ? 0.5 : 1 }]}>
        <Text style={{ color: cur ? C.ink : C.mute, fontSize: 15 }}>{cur ? cur.nome : placeholder}</Text>
        <Ionicons name="chevron-down" size={18} color={C.slate} />
      </Pressable>
      <Sheet visible={open} onClose={fechar} title={label} tall>
        {options.length > 8 && <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}><SearchBox value={busca} onChangeText={setBusca} placeholder="Pesquisar…" /></View>}
        <FlatList data={lista} keyExtractor={(o) => String(o.id)} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const sel = String(item.id) === String(value);
            return (
              <Pressable onPress={() => { onSelect(item.id); fechar(); }}
                style={{ paddingVertical: 15, paddingHorizontal: 20, backgroundColor: sel ? C.primarySoft : C.surface, borderTopWidth: 1, borderTopColor: C.line, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[S.text, sel && { fontWeight: '800', color: C.primary }]}>{item.nome}</Text>
                {sel && <Ionicons name="checkmark" size={20} color={C.primary} />}
              </Pressable>
            );
          }}
          ListEmptyComponent={<Empty title="Sem opções" icon="search-outline" />} />
      </Sheet>
    </Field>
  );
}

/** Faixa visível quando os pagamentos estão em modo de demonstração. */
export function DemoBanner() {
  const { demo } = useApp();
  if (!demo) return null;
  return (
    <View style={{ backgroundColor: C.accentSoft, borderRadius: 12, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#fcd34d' }}>
      <Ionicons name="information-circle" size={18} color="#92400e" />
      <Text style={{ color: '#92400e', fontWeight: '700', flex: 1, fontSize: 13 }}>Modo demonstração – nenhum valor foi cobrado</Text>
    </View>
  );
}
