import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { Button, DemoBanner, Empty, ErrorView, Loading } from '../components';
import { C, S, kz, shadow } from '../theme';
import { api } from '../api';
import { useLoad } from '../hooks';
import { useApp } from '../state';
import { useDialog } from '../dialog';

export default function Checkout({ navigation }) {
  const { cart } = useApp();
  const dialog = useDialog();
  const { data: ends, loading, error, reload } = useLoad(() => api.get('/me/enderecos'));
  const [sel, setSel] = useState(null); const [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { reload(true); }, [reload]));
  const escolhido = sel ?? ends?.find((e) => e.principal)?.id ?? ends?.[0]?.id;
  if (loading && !ends) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;

  const confirmar = async () => {
    setBusy(true);
    try {
      const ck = await api.post('/checkout', { endereco_id: escolhido });
      navigation.replace('Pagamento', { checkoutId: ck.id });
    } catch (e) { dialog.alert('Não foi possível confirmar', e.message); } finally { setBusy(false); }
  };
  return (
    <View style={S.screen}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <DemoBanner />
        <Text style={S.h2}>Morada de entrega</Text>
        {!ends.length ? <Empty icon="location-outline" title="Ainda não tem moradas" text="Adicione onde quer receber o telemóvel." /> : ends.map((e) => {
          const on = escolhido === e.id;
          return (
            <Pressable key={e.id} onPress={() => setSel(e.id)} style={[S.card, { borderColor: on ? C.primary : C.line, borderWidth: on ? 2 : 1, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }]}>
              <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? C.primary : C.mute} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={S.h3}>{e.rotulo} · {e.destinatario}</Text>
                <Text style={S.text}>{[e.bairro, e.comuna, e.municipio, e.provincia].filter(Boolean).join(', ')}</Text>
                {!!e.referencia && <Text style={S.muted}>{e.referencia}</Text>}
                <Text style={S.muted}>{e.telefone}</Text>
              </View>
            </Pressable>
          );
        })}
        <Button title="Adicionar nova morada" icon="add" kind="soft" onPress={() => navigation.navigate('EnderecoForm')} />
        <View style={S.card}>
          <Text style={[S.h3, { marginBottom: 8 }]}>Resumo</Text>
          {cart.itens.map((i) => (
            <View key={i.produto.id} style={[S.between, { paddingVertical: 5 }]}>
              <Text style={[S.text, { flex: 1 }]} numberOfLines={1}>{i.quantidade} × {i.produto.nome}</Text>
              <Text style={S.text}>{kz(i.total)}</Text>
            </View>
          ))}
          <View style={[S.between, { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }]}><Text style={S.h3}>Subtotal</Text><Text style={S.h3}>{kz(cart.subtotal)}</Text></View>
          <Text style={[S.muted, { marginTop: 8 }]}>Ao confirmar, reservamos o stock por alguns minutos e calculamos a entrega.</Text>
        </View>
      </ScrollView>
      <View style={[{ padding: 16, backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line }, shadow(2)]}>
        <Button title="Confirmar encomenda" icon="lock-closed" onPress={confirmar} loading={busy} disabled={!escolhido} />
      </View>
    </View>
  );
}
