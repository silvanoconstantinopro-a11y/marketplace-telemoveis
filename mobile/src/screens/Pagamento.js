import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, DemoBanner, ErrorView, Loading } from '../components';
import { C, S, kz, shadow } from '../theme';
import { api } from '../api';
import { useLoad } from '../hooks';
import { useApp } from '../state';
import { useDialog } from '../dialog';

/* Fluxo: o cliente toca em "Pagar" → "A processar…" → pagamento confirmado pelo servidor → "Pagamento realizado com sucesso".
   O resultado vem sempre do backend (polling); a app nunca decide sozinha que foi pago. */
export default function Pagamento({ route, navigation }) {
  const { checkoutId } = route.params;
  const { refreshCart, refreshNotifs } = useApp();
  const dialog = useDialog();
  const insets = useSafeAreaInsets();
  const { data: ck, loading, error, reload } = useLoad(() => api.get(`/checkout/${checkoutId}`), [checkoutId]);
  const [fase, setFase] = useState('inicio'); // inicio | processando | sucesso | falha
  const [info, setInfo] = useState(null); const [msg, setMsg] = useState(''); const [restante, setRestante] = useState(null);
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => {
    if (!ck || fase === 'sucesso') return undefined;
    const tick = () => setRestante(Math.max(0, Math.floor((new Date(ck.reserva_expira_em) - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [ck, fase]);
  useEffect(() => { if (ck?.estado === 'pago') setFase('sucesso'); }, [ck]);

  const pagar = async () => {
    setFase('processando'); setMsg('');
    try {
      const r = await api.post(`/checkout/${checkoutId}/pagar`); setInfo(r);
      const inicio = Date.now();
      clearInterval(timer.current);
      timer.current = setInterval(async () => {
        try {
          const s = await api.get(`/checkout/${checkoutId}/pagamento`);
          if (s.pagamento?.estado === 'pago') { clearInterval(timer.current); setFase('sucesso'); refreshCart(); refreshNotifs(); }
          else if (s.pagamento && ['falhado', 'expirado'].includes(s.pagamento.estado)) { clearInterval(timer.current); setMsg(s.pagamento.estado === 'expirado' ? 'A reserva expirou.' : 'O pagamento não foi autorizado.'); setFase('falha'); }
          else if (Date.now() - inicio > 120000) { clearInterval(timer.current); setMsg('Está a demorar mais do que o normal. Verifique "Minhas encomendas" daqui a pouco.'); setFase('falha'); }
        } catch { /* mantém a tentativa seguinte */ }
      }, 1000);
    } catch (e) { setMsg(e.message); setFase('falha'); }
  };
  const cancelar = async () => {
    const ok = await dialog.confirm('Cancelar pedido?', 'A reserva dos produtos será libertada.', { ok: 'Cancelar pedido', cancel: 'Voltar', destructive: true });
    if (!ok) return;
    try { await api.post(`/checkout/${checkoutId}/cancelar`); refreshCart(); navigation.navigate('Tabs'); } catch (e) { dialog.alert('Erro', e.message); }
  };

  if (loading && !ck) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;

  if (fase === 'sucesso') {
    return (
      <View style={[S.screen, { alignItems: 'center', justifyContent: 'center', padding: 28 }]}>
        <View style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: C.okSoft, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 74, height: 74, borderRadius: 37, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={46} color="#fff" /></View>
        </View>
        <Text style={[S.h1, { textAlign: 'center', marginTop: 24 }]}>Pagamento realizado com sucesso</Text>
        <Text style={[S.muted, { textAlign: 'center', marginTop: 10, lineHeight: 20 }]}>Pedido {ck.codigo} · {kz(ck.total)}{'\n'}As lojas já foram notificadas e vão preparar a sua encomenda.</Text>
        {(info?.simulado || ck?.simulado) && <View style={{ marginTop: 16, alignSelf: 'stretch' }}><DemoBanner /></View>}
        <View style={{ width: '100%', marginTop: 28, gap: 10 }}>
          <Button title="Ver encomenda" icon="receipt-outline" onPress={() => navigation.reset({ index: 1, routes: [{ name: 'Tabs' }, { name: 'Encomendas' }] })} />
          <Button title="Continuar a comprar" kind="ghost" onPress={() => navigation.navigate('Tabs', { screen: 'Início' })} />
        </View>
      </View>
    );
  }
  const mm = restante != null ? `${String(Math.floor(restante / 60)).padStart(2, '0')}:${String(restante % 60).padStart(2, '0')}` : '';
  const proc = fase === 'processando';
  return (
    <View style={S.screen}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Text style={S.h1}>Pagamento</Text>
        <DemoBanner />
        {ck.encomendas.map((e) => (
          <View key={e.id} style={S.card}>
            <View style={[S.row, { gap: 8, marginBottom: 6 }]}><Ionicons name="storefront-outline" size={18} color={C.primary} /><Text style={S.h3}>{e.loja_nome}</Text></View>
            {e.itens.map((i) => <View key={i.id} style={[S.between, { paddingVertical: 4 }]}><Text style={[S.text, { flex: 1 }]} numberOfLines={1}>{i.quantidade} × {i.nome}</Text><Text style={S.text}>{kz(i.total)}</Text></View>)}
            <View style={[S.between, { marginTop: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line }]}><Text style={S.muted}>Entrega ({e.prazo_dias} dia(s))</Text><Text style={S.text}>{kz(e.taxa_entrega)}</Text></View>
          </View>
        ))}
        <View style={S.card}>
          <View style={S.between}><Text style={S.h2}>Total a pagar</Text><Text style={S.h1}>{kz(ck.total)}</Text></View>
          <Text style={[S.muted, { marginTop: 6 }]}>Entrega em {[ck.municipio, ck.provincia].join(', ')}</Text>
        </View>
        <View style={[S.card, { borderColor: C.primary, borderWidth: 2, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontWeight: '900', color: C.accentInk }}>MX</Text></View>
          <View style={{ flex: 1 }}><Text style={S.h3}>Multicaixa Express</Text><Text style={S.muted}>Pagamento seguro</Text></View>
          <Ionicons name="shield-checkmark" size={22} color={C.ok} />
        </View>
        {!!mm && <Text style={[S.muted, { textAlign: 'center' }]}>Reserva garantida durante {mm}</Text>}
        {fase === 'falha' && <View style={{ backgroundColor: C.badSoft, padding: 14, borderRadius: 14 }}><Text style={{ color: C.bad, fontWeight: '700' }}>{msg}</Text></View>}
        {proc && (
          <View style={[S.card, { alignItems: 'center', padding: 22, gap: 10 }]}>
            <ActivityIndicator size="large" color={C.primary} />
            <Text style={S.h3}>A processar pagamento…</Text>
            <Text style={[S.muted, { textAlign: 'center' }]}>{info?.simulado ? 'Modo demonstração: confirmação em poucos segundos.' : 'Autorize o pagamento na sua aplicação Multicaixa Express.'}</Text>
          </View>
        )}
      </ScrollView>
      <View style={[{ padding: 16, paddingBottom: insets.bottom + 16, backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line, gap: 10 }, shadow(2)]}>
        <Button title={fase === 'falha' ? 'Tentar novamente' : `Pagar ${kz(ck.total)}`} icon="card" onPress={pagar} disabled={proc || restante === 0} kind="accent" />
        {!proc && <Button title="Cancelar pedido" kind="ghost" onPress={cancelar} />}
      </View>
    </View>
  );
}
