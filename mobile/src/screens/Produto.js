import React, { useState } from 'react';
import { FlatList, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ErrorView, HeartButton, Loading, Photo, Pill, Price, ProductCard, Stepper } from '../components';
import { C, S, kz, shadow, useW } from '../theme';
import { api } from '../api';
import { useLoad } from '../hooks';
import { useApp } from '../state';
import { useDialog } from '../dialog';

export default function Produto({ route, navigation }) {
  const { id } = route.params;
  const W = useW();
  const insets = useSafeAreaInsets();
  const dialog = useDialog();
  const { user, cart, setQtd } = useApp();
  const { data: p, loading, error, reload } = useLoad(() => api.get(`/catalog/products/${id}`), [id]);
  const [qtd, setQ] = useState(1); const [busy, setBusy] = useState(false); const [idx, setIdx] = useState(0);
  if (loading && !p) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;

  const noCarrinho = cart.itens.find((i) => i.produto.id === p.id)?.quantidade || 0;
  const restante = p.disponivel - noCarrinho;
  const add = async () => {
    if (!user) return navigation.navigate('Login');
    setBusy(true);
    try {
      await setQtd(p.id, noCarrinho + qtd);
      setQ(1);
      dialog.toast('Adicionado ao carrinho', { label: 'Ver carrinho', onPress: () => navigation.navigate('Tabs', { screen: 'Carrinho' }) });
    } catch (e) { dialog.alert('Não foi possível adicionar', e.message); } finally { setBusy(false); }
  };
  const specs = {
    'Memória RAM': p.ram_gb && `${p.ram_gb} GB`, Armazenamento: p.armazenamento_gb && `${p.armazenamento_gb} GB`, Cor: p.cor,
    Estado: p.estado_equipamento, Garantia: p.garantia_meses ? `${p.garantia_meses} meses` : 'Sem garantia', ...p.especificacoes,
  };
  return (
    <View style={S.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ backgroundColor: '#e8edf3' }}>
          <FlatList horizontal pagingEnabled data={p.imagens.length ? p.imagens : [null]} keyExtractor={(u, i) => String(i)} showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setIdx(Math.round(e.nativeEvent.contentOffset.x / W))}
            renderItem={({ item }) => <Photo uri={item} style={{ width: W, height: W * 0.9 }} />} />
          <HeartButton id={p.id} size={22} style={{ position: 'absolute', top: 12, right: 14, width: 42, height: 42, borderRadius: 21 }} />
          {p.imagens.length > 1 && (
            <View style={{ position: 'absolute', bottom: 14, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
              {p.imagens.map((_, i) => <View key={i} style={{ width: i === idx ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === idx ? C.primary : 'rgba(255,255,255,.9)' }} />)}
            </View>
          )}
        </View>

        <View style={{ padding: 18, gap: 12, marginTop: -18, backgroundColor: C.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: C.primary, letterSpacing: 0.6 }}>{(p.marca || '').toUpperCase()}</Text>
          <Text style={S.h1}>{p.nome}</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Pill text={p.estado_equipamento} tone="info" />
            {p.garantia_meses > 0 && <Pill text={`Garantia ${p.garantia_meses} meses`} tone="ok" />}
            {p.em_stock ? <Pill text={p.disponivel <= 3 ? `Restam ${p.disponivel}` : 'Em stock'} tone={p.disponivel <= 3 ? 'warn' : 'ok'} /> : <Pill text="Esgotado" tone="bad" />}
          </View>
          {!!p.descricao && <Text style={[S.text, { color: C.slate }]}>{p.descricao}</Text>}

          <View style={[S.card, S.row, { gap: 12, marginTop: 4 }]}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="storefront" size={22} color={C.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={S.muted}>Vendido por</Text>
              <Text style={S.h3}>{p.loja_nome}</Text>
              <Text style={S.muted}>{p.loja_municipio}, {p.loja_provincia}</Text>
            </View>
          </View>

          <View style={S.card}>
            <Text style={[S.h3, { marginBottom: 6 }]}>Características</Text>
            {Object.entries(specs).filter(([, v]) => v).map(([k, v], i, arr) => (
              <View key={k} style={[S.between, { paddingVertical: 10, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderBottomColor: C.line }]}>
                <Text style={S.muted}>{k}</Text>
                <Text style={[S.text, { fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 }]}>{String(v)}</Text>
              </View>
            ))}
          </View>
          {noCarrinho > 0 && <Text style={[S.muted, { textAlign: 'center' }]}>Já tem {noCarrinho} no carrinho.</Text>}
        </View>

        {p.semelhantes?.length > 0 && (
          <View style={{ marginTop: 10 }}>
            <Text style={[S.h2, { paddingHorizontal: 18, marginBottom: 12 }]}>Também pode gostar</Text>
            <FlatList horizontal showsHorizontalScrollIndicator={false} data={p.semelhantes} keyExtractor={(x) => String(x.id)} contentContainerStyle={{ paddingHorizontal: 18, gap: 12, paddingBottom: 6 }}
              renderItem={({ item }) => <ProductCard p={item} width={164} onPress={() => navigation.push('Produto', { id: item.id })} />} />
          </View>
        )}
      </ScrollView>

      <View style={[{ backgroundColor: C.surface, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: C.line, gap: 10 }, shadow(2)]}>
        <View style={S.between}>
          <Price p={p} big />
          {p.em_stock && restante > 0 && <Stepper value={qtd} max={Math.min(restante, 20)} onChange={(v) => setQ(Math.max(1, v))} />}
        </View>
        <Button title={p.em_stock ? 'Adicionar ao carrinho' : 'Indisponível'} icon="bag-add" onPress={add} loading={busy} disabled={!p.em_stock || restante <= 0} kind="accent" />
      </View>
    </View>
  );
}
