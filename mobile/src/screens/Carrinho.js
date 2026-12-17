import React, { useCallback } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Empty, Photo, Pill, ScreenHeader, Stepper } from '../components';
import { C, S, kz, shadow } from '../theme';
import { useApp } from '../state';
import { useDialog } from '../dialog';

export default function Carrinho({ navigation }) {
  const { user, cart, setQtd, refreshCart } = useApp();
  const dialog = useDialog();
  const insets = useSafeAreaInsets();
  useFocusEffect(useCallback(() => { if (user) refreshCart(); }, [user, refreshCart]));

  if (!user) return (
    <View style={S.screen}><ScreenHeader title="Carrinho" />
      <Empty icon="bag-handle-outline" title="Entre para ver o carrinho" text="Crie conta ou inicie sessão para comprar." action={<Button title="Entrar" onPress={() => navigation.navigate('Login')} />} /></View>
  );
  if (!cart.itens.length) return (
    <View style={S.screen}><ScreenHeader title="Carrinho" />
      <Empty icon="bag-handle-outline" title="O carrinho está vazio" text="Explore os telemóveis e adicione o que gostar." action={<Button title="Explorar telemóveis" icon="search" onPress={() => navigation.navigate('Explorar')} />} /></View>
  );

  const mudar = async (id, q) => { try { await setQtd(id, q); } catch (e) { dialog.alert('Quantidade indisponível', e.message); } };
  const problema = cart.itens.some((i) => !i.disponivel_ok);
  return (
    <View style={S.screen}>
      <FlatList data={cart.itens} keyExtractor={(i) => String(i.produto.id)} contentContainerStyle={{ padding: 16, paddingTop: 0 }} ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListHeaderComponent={<ScreenHeader title="Carrinho" subtitle={`${cart.quantidade_total} produto(s)`} />}
        renderItem={({ item: i }) => (
          <View style={[S.card, S.row, { gap: 14, alignItems: 'flex-start' }]}>
            <Pressable onPress={() => navigation.navigate('Produto', { id: i.produto.id })}><Photo uri={i.produto.imagem} style={{ width: 86, height: 86, borderRadius: 14 }} /></Pressable>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={S.h3} numberOfLines={2}>{i.produto.nome}</Text>
              <Text style={S.muted}>{i.produto.loja_nome}</Text>
              <Text style={{ fontWeight: '800', color: C.ink, fontSize: 16 }}>{kz(i.produto.preco_final)}</Text>
              {!i.disponivel_ok && <Pill text={`Só ${i.produto.disponivel} disponível(eis)`} tone="bad" />}
              <View style={[S.between, { marginTop: 6 }]}>
                <Stepper value={i.quantidade} max={Math.max(1, i.produto.disponivel)} onChange={(q) => mudar(i.produto.id, q)} />
                <Pressable onPress={() => mudar(i.produto.id, 0)} hitSlop={8} accessibilityLabel="Remover"><Ionicons name="trash-outline" size={21} color={C.bad} /></Pressable>
              </View>
            </View>
          </View>
        )} />
      <View style={[{ backgroundColor: C.surface, padding: 16, paddingBottom: 16, borderTopWidth: 1, borderTopColor: C.line, gap: 10 }, shadow(2)]}>
        <View style={S.between}><Text style={S.muted}>Subtotal ({cart.quantidade_total} unid.)</Text><Text style={S.h1}>{kz(cart.subtotal)}</Text></View>
        <Text style={S.muted}>A taxa de entrega é calculada no passo seguinte, conforme a sua morada.</Text>
        <Button title="Finalizar compra" icon="arrow-forward" onPress={() => navigation.navigate('Checkout')} disabled={problema} />
      </View>
    </View>
  );
}
