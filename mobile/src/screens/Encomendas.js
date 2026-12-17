import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Empty, ErrorView, Loading, Photo, Pill } from '../components';
import { C, S, kz } from '../theme';
import { api } from '../api';
import { useLoad } from '../hooks';
import { useDialog } from '../dialog';

export const ESTADO = {
  aguarda_pagamento: ['Aguarda pagamento', 'warn'], paga: ['Paga', 'info'], em_preparacao: ['Em preparação', 'warn'], enviada: ['Enviada', 'info'],
  entregue: ['Entregue', 'ok'], concluida: ['Concluída', 'ok'], cancelada: ['Cancelada', 'bad'], pagamento_falhado: ['Pagamento falhado', 'bad'],
};
const d = (x) => new Date(x).toLocaleString('pt-AO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const est = (e) => ESTADO[e] || [String(e).replace(/_/g, ' '), 'neutral'];

export function Encomendas({ navigation }) {
  const { data, loading, error, reload } = useLoad(() => api.get('/me/encomendas?limit=50'));
  const [ref, setRef] = useState(false);
  useFocusEffect(useCallback(() => { reload(true); }, [reload]));
  if (loading && !data) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;
  return (
    <FlatList style={S.screen} data={data} keyExtractor={(e) => String(e.id)} contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={ref} onRefresh={async () => { setRef(true); await reload(true); setRef(false); }} />}
      ListEmptyComponent={<Empty icon="receipt-outline" title="Ainda não fez encomendas" text="Quando comprar, acompanhe tudo aqui." action={<Button title="Explorar telemóveis" icon="search" onPress={() => navigation.navigate('Tabs', { screen: 'Explorar' })} />} />}
      renderItem={({ item: e }) => (
        <Pressable style={({ pressed }) => [S.card, { gap: 10, opacity: pressed ? 0.92 : 1 }]} onPress={() => navigation.navigate('EncomendaDetalhe', { id: e.id })}>
          <View style={S.between}><Text style={S.h3}>{e.codigo}</Text><Pill text={est(e.estado)[0]} tone={est(e.estado)[1]} /></View>
          <View style={[S.row, { gap: 8 }]}>
            {e.itens.slice(0, 3).map((i, k) => <Photo key={k} uri={i.imagem_url} style={{ width: 52, height: 52, borderRadius: 12 }} />)}
            <Text style={[S.muted, { flex: 1 }]} numberOfLines={2}>{e.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(', ')}</Text>
          </View>
          <View style={S.between}><Text style={S.muted}>{e.loja_nome} · {d(e.criado_em)}</Text><Text style={S.h3}>{kz(e.total)}</Text></View>
        </Pressable>
      )} />
  );
}

export function EncomendaDetalhe({ route, navigation }) {
  const { id } = route.params;
  const dialog = useDialog();
  const { data: e, loading, error, reload } = useLoad(() => api.get(`/me/encomendas/${id}`), [id]);
  const [busy, setBusy] = useState(false);
  if (loading && !e) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;
  const confirmar = async () => {
    setBusy(true);
    try { await api.post(`/me/encomendas/${id}/confirmar-recebimento`); reload(true); } catch (x) { dialog.alert('Erro', x.message); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={S.screen} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={S.between}><Text style={S.h1}>{e.codigo}</Text><Pill text={est(e.estado)[0]} tone={est(e.estado)[1]} /></View>
      <View style={S.card}>
        <Text style={S.h3}>Acompanhamento</Text>
        {e.eventos.map((ev, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            <View style={{ alignItems: 'center' }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i === e.eventos.length - 1 ? C.accent : C.primary }} />
              {i < e.eventos.length - 1 && <View style={{ width: 2, flex: 1, backgroundColor: C.line, marginTop: 2 }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: 8 }}>
              <Text style={{ fontWeight: '700', color: C.ink }}>{est(ev.estado)[0]}</Text>
              <Text style={S.muted}>{d(ev.criado_em)}</Text>
              {!!ev.nota && <Text style={S.muted}>{ev.nota}</Text>}
            </View>
          </View>
        ))}
        {!!e.codigo_rastreio && <Text style={[S.muted, { marginTop: 6 }]}>Código de rastreio: {e.codigo_rastreio}</Text>}
        {!!e.previsao && !['entregue', 'concluida', 'cancelada'].includes(e.estado) && <Text style={[S.muted, { marginTop: 4 }]}>Previsão de entrega: {new Date(e.previsao).toLocaleDateString('pt-AO')}</Text>}
      </View>
      <View style={S.card}>
        <Text style={[S.h3, { marginBottom: 6 }]}>Produtos</Text>
        {e.itens.map((i) => (
          <View key={i.id} style={[S.row, { gap: 12, paddingVertical: 7 }]}>
            <Photo uri={i.imagem_url} style={{ width: 56, height: 56, borderRadius: 12 }} />
            <View style={{ flex: 1 }}><Text style={S.text} numberOfLines={2}>{i.nome}</Text><Text style={S.muted}>{i.quantidade} × {kz(i.preco_unitario)}</Text></View>
            <Text style={S.h3}>{kz(i.total)}</Text>
          </View>
        ))}
        <View style={[S.between, { marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }]}><Text style={S.muted}>Entrega</Text><Text style={S.text}>{kz(e.taxa_entrega)}</Text></View>
        <View style={[S.between, { marginTop: 4 }]}><Text style={S.h3}>Total</Text><Text style={S.h2}>{kz(e.total)}</Text></View>
      </View>
      <View style={S.card}>
        <View style={[S.row, { gap: 8, marginBottom: 6 }]}><Ionicons name="location-outline" size={18} color={C.primary} /><Text style={S.h3}>Entrega</Text></View>
        <Text style={S.text}>{e.destinatario} · {e.telefone}</Text>
        <Text style={S.muted}>{[e.bairro, e.comuna, e.municipio, e.provincia].filter(Boolean).join(', ')}</Text>
        <Text style={[S.muted, { marginTop: 6 }]}>Loja: {e.loja_nome} · {e.loja_telefone}</Text>
      </View>
      {['enviada', 'entregue'].includes(e.estado) && <Button title="Confirmar que recebi" icon="checkmark-circle" onPress={confirmar} loading={busy} />}
      <Button title="Tenho um problema com esta encomenda" kind="ghost" onPress={() => navigation.navigate('Ajuda', { encomendaId: e.id })} />
    </ScrollView>
  );
}
