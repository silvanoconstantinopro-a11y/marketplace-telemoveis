import React, { useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorView, Loading, Photo, ProductCard } from '../components';
import { C, S, shadow, useW } from '../theme';
import { api } from '../api';
import { useLoad } from '../hooks';
import { useApp } from '../state';

const CORES = [['#0f766e', '#0b4f4a'], ['#7c3aed', '#4338ca'], ['#ea580c', '#be123c']];

function Row({ title, items, nav }) {
  if (!items?.length) return null;
  return (
    <View style={{ marginTop: 26 }}>
      <Text style={[S.h2, { paddingHorizontal: 16, marginBottom: 12 }]}>{title}</Text>
      <FlatList horizontal showsHorizontalScrollIndicator={false} data={items} keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 6, gap: 12 }}
        renderItem={({ item }) => <ProductCard p={item} width={164} onPress={() => nav.navigate('Produto', { id: item.id })} />} />
    </View>
  );
}

function Banners({ banners, nav }) {
  const W = useW();
  const [idx, setIdx] = useState(0);
  const largura = W - 32;
  return (
    <View style={{ marginTop: 18 }}>
      <FlatList horizontal showsHorizontalScrollIndicator={false} data={banners} keyExtractor={(b) => String(b.id)}
        snapToInterval={largura + 12} decelerationRate="fast" contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        onScroll={(e) => setIdx(Math.round(e.nativeEvent.contentOffset.x / (largura + 12)))} scrollEventThrottle={64}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => (item.produto_id ? nav.navigate('Produto', { id: item.produto_id }) : nav.navigate('Explorar', { promocao: true }))}>
            <LinearGradient colors={CORES[index % CORES.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={[{ width: largura, height: 158, borderRadius: 22, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', padding: 16 }, shadow(1)]}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800', letterSpacing: -0.3 }} numberOfLines={3}>{item.titulo}</Text>
                <Text style={{ color: 'rgba(255,255,255,.82)', marginTop: 6, fontSize: 13 }} numberOfLines={2}>{item.subtitulo}</Text>
                <View style={{ marginTop: 12, backgroundColor: '#fff', alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 14, paddingVertical: 6 }}>
                  <Text style={{ color: CORES[index % CORES.length][0], fontWeight: '800', fontSize: 13 }}>Ver agora</Text>
                </View>
              </View>
              <Photo uri={item.imagem_url} style={{ width: 118, height: 118, borderRadius: 18 }} />
            </LinearGradient>
          </Pressable>
        )} />
      {banners.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 }}>
          {banners.map((b, i) => <View key={b.id} style={{ width: i === idx ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === idx ? C.primary : C.line }} />)}
        </View>
      )}
    </View>
  );
}

export default function Home({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useApp();
  const { data, loading, error, reload } = useLoad(() => api.get('/catalog/home'));
  const [refreshing, setRefreshing] = useState(false);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;
  const primeiro = user?.nome?.split(' ')[0];
  return (
    <ScrollView style={S.screen} contentContainerStyle={{ paddingBottom: 36 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(true); setRefreshing(false); }} />}>
      <LinearGradient colors={[C.primaryDark, C.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ paddingTop: insets.top + 18, paddingHorizontal: 18, paddingBottom: 28, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
        <Text style={{ color: 'rgba(255,255,255,.8)', fontWeight: '600' }}>{primeiro ? `Olá, ${primeiro} 👋` : 'Bem-vindo 👋'}</Text>
        <Text style={{ color: '#fff', fontSize: 27, fontWeight: '800', marginTop: 4, letterSpacing: -0.5, lineHeight: 33 }}>Encontre o seu próximo telemóvel</Text>
        <Pressable onPress={() => navigation.navigate('Explorar', { focus: true })}
          style={[{ marginTop: 18, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow(2)]}>
          <Ionicons name="search" size={20} color={C.slate} />
          <Text style={{ color: C.mute, fontSize: 15, flex: 1 }}>Pesquisar modelo ou marca…</Text>
          <Ionicons name="options-outline" size={20} color={C.primary} />
        </Pressable>
      </LinearGradient>

      {data.banners.length > 0 && <Banners banners={data.banners} nav={navigation} />}

      <View style={{ marginTop: 26 }}>
        <Text style={[S.h2, { paddingHorizontal: 16, marginBottom: 12 }]}>Marcas</Text>
        <FlatList horizontal showsHorizontalScrollIndicator={false} data={data.marcas} keyExtractor={(m) => String(m.id)} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}
          renderItem={({ item }) => (
            <Pressable onPress={() => navigation.navigate('Explorar', { marca_id: item.id })} style={{ alignItems: 'center', width: 66 }}>
              <View style={[{ width: 58, height: 58, borderRadius: 20, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line }, shadow(1)]}>
                <Text style={{ fontSize: 22, fontWeight: '800', color: C.primary }}>{item.nome.charAt(0).toUpperCase()}</Text>
              </View>
              <Text style={{ marginTop: 6, fontSize: 12, fontWeight: '700', color: C.ink }} numberOfLines={1}>{item.nome}</Text>
            </Pressable>
          )} />
      </View>

      <Row title="Em destaque" items={data.destaques} nav={navigation} />
      <Row title="Ofertas especiais" items={data.ofertas} nav={navigation} />
      <Row title="Mais vendidos" items={data.mais_vendidos} nav={navigation} />
      <Row title="Novidades" items={data.recentes} nav={navigation} />
      <Row title="Sugestões para si" items={data.sugestoes} nav={navigation} />
    </ScrollView>
  );
}
