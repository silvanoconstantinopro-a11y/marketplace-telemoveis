import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, Empty, ErrorView, Field, Input, ProductCard, ScreenHeader, SearchBox, SelectField, Sheet } from '../components';
import { C, S, useW } from '../theme';
import { api, qs } from '../api';

const ORDENS = [['recentes', 'Mais recentes'], ['preco_asc', 'Preço: menor'], ['preco_desc', 'Preço: maior'], ['vendidos', 'Mais vendidos'], ['promocao', 'Maiores descontos']];
const VAZIO = { marca_id: '', estado: '', min_preco: '', max_preco: '', provincia_id: '', ordenar: 'recentes', promocao: '', disponivel: '' };
const CHAVES_FILTRO = ['marca_id', 'estado', 'min_preco', 'max_preco', 'provincia_id', 'promocao', 'disponivel'];

export default function Explorar({ navigation, route }) {
  const W = useW();
  const [q, setQ] = useState('');
  const [f, setF] = useState(VAZIO);
  const [marcas, setMarcas] = useState([]); const [provs, setProvs] = useState([]); const [itens, setItens] = useState([]);
  const [page, setPage] = useState(1); const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(null); const [filtros, setFiltros] = useState(false);
  const inputRef = useRef(null); const seq = useRef(0);

  useEffect(() => {
    api.get('/catalog/brands').then(setMarcas).catch(() => {});
    api.get('/locations/provincias').then(setProvs).catch(() => {});
  }, []);

  // Parâmetros vindos de outros ecrãs (marca, promoção, focar pesquisa). São aplicados uma vez e depois limpos.
  // CORRECÇÃO: antes, setParams({... undefined}) criava sempre um objecto novo e o efeito repetia-se para sempre
  // ("Maximum update depth exceeded"). Agora só limpamos quando ainda há algum valor por limpar.
  useEffect(() => {
    const p = route.params;
    if (!p || !(p.marca_id || p.promocao || p.focus)) return;
    setF((s) => ({ ...s, marca_id: p.marca_id ? String(p.marca_id) : s.marca_id, promocao: p.promocao ? '1' : s.promocao }));
    if (p.focus) setTimeout(() => inputRef.current?.focus?.(), 300);
    navigation.setParams({ marca_id: undefined, promocao: undefined, focus: undefined });
  }, [route.params, navigation]);

  const load = useCallback(async (pg, reset) => {
    const id = ++seq.current; setLoading(true); setError(null);
    try {
      const d = await api.get(`/catalog/products${qs({ ...f, q, page: pg, limit: 12 })}`);
      if (id !== seq.current) return;
      setItens((prev) => (reset ? d.itens : [...prev, ...d.itens])); setTotal(Number(d.total)); setPage(pg);
    } catch (e) { if (id === seq.current) setError(e.message); } finally { if (id === seq.current) setLoading(false); }
  }, [f, q]);
  useEffect(() => { const t = setTimeout(() => load(1, true), 300); return () => clearTimeout(t); }, [load]);

  const ativos = CHAVES_FILTRO.filter((k) => f[k]).length;
  const cardW = (W - 16 * 2 - 12) / 2;

  return (
    <View style={S.screen}>
      <ScreenHeader title="Explorar" subtitle={loading && !itens.length ? 'A pesquisar…' : `${total} telemóvel(is) encontrado(s)`}>
        <View style={[S.row, { marginTop: 12, gap: 10 }]}>
          <SearchBox ref={inputRef} style={{ flex: 1 }} value={q} onChangeText={setQ} placeholder="Pesquisar telemóveis" />
          <Pressable onPress={() => setFiltros(true)} accessibilityLabel="Filtros"
            style={{ width: 50, height: 50, borderRadius: 14, backgroundColor: ativos ? C.primary : C.surface, borderWidth: 1.5, borderColor: ativos ? C.primary : C.line, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="options" size={22} color={ativos ? '#fff' : C.primary} />
            {ativos > 0 && <View style={{ position: 'absolute', top: -6, right: -6, backgroundColor: C.accent, borderRadius: 99, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 11, fontWeight: '800', color: C.accentInk }}>{ativos}</Text></View>}
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          <Chip label="Todas" active={!f.marca_id} onPress={() => setF({ ...f, marca_id: '' })} />
          {marcas.map((m) => <Chip key={m.id} label={m.nome} active={String(f.marca_id) === String(m.id)} onPress={() => setF({ ...f, marca_id: String(f.marca_id) === String(m.id) ? '' : String(m.id) })} />)}
        </ScrollView>
      </ScreenHeader>

      {error && !itens.length ? <ErrorView message={error} onRetry={() => load(1, true)} /> : (
        <FlatList data={itens} numColumns={2} keyExtractor={(p) => String(p.id)} contentContainerStyle={{ padding: 16, paddingTop: 6 }}
          columnWrapperStyle={{ gap: 12 }} ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          renderItem={({ item }) => <ProductCard p={item} width={cardW} onPress={() => navigation.navigate('Produto', { id: item.id })} />}
          onEndReachedThreshold={0.4} onEndReached={() => { if (!loading && itens.length < total) load(page + 1, false); }}
          ListFooterComponent={loading && itens.length ? <ActivityIndicator style={{ margin: 16 }} color={C.primary} /> : null}
          ListEmptyComponent={loading ? <ActivityIndicator style={{ margin: 40 }} color={C.primary} size="large" /> : <Empty icon="search-outline" title="Nenhum resultado" text="Experimente outra marca ou limpe os filtros." action={ativos || q ? <Button title="Limpar filtros" kind="soft" onPress={() => { setF(VAZIO); setQ(''); }} /> : null} />} />
      )}

      <Sheet visible={filtros} onClose={() => setFiltros(false)} title="Filtros" tall>
        <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 4 }} keyboardShouldPersistTaps="handled">
          <Text style={S.label}>Ordenar por</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>{ORDENS.map(([k, t]) => <View key={k} style={{ marginBottom: 8 }}><Chip label={t} active={f.ordenar === k} onPress={() => setF({ ...f, ordenar: k })} /></View>)}</View>
          <Text style={S.label}>Estado do equipamento</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>{[['', 'Todos'], ['novo', 'Novo'], ['recondicionado', 'Recondicionado'], ['usado', 'Usado']].map(([k, t]) => <View key={k} style={{ marginBottom: 8 }}><Chip label={t} active={f.estado === k} onPress={() => setF({ ...f, estado: k })} /></View>)}</View>
          <View style={S.row}>
            <View style={{ flex: 1 }}><Field label="Preço mínimo (Kz)"><Input keyboardType="number-pad" value={f.min_preco} onChangeText={(v) => setF({ ...f, min_preco: v.replace(/\D/g, '') })} /></Field></View>
            <View style={{ width: 10 }} />
            <View style={{ flex: 1 }}><Field label="Preço máximo (Kz)"><Input keyboardType="number-pad" value={f.max_preco} onChangeText={(v) => setF({ ...f, max_preco: v.replace(/\D/g, '') })} /></Field></View>
          </View>
          <SelectField label="Loja na província" value={f.provincia_id} options={[{ id: '', nome: 'Todo o país' }, ...provs]} onSelect={(v) => setF({ ...f, provincia_id: String(v) })} placeholder="Todo o país" />
          <View style={{ flexDirection: 'row', marginBottom: 20 }}>
            <Chip icon="pricetag" label="Só em promoção" active={!!f.promocao} onPress={() => setF({ ...f, promocao: f.promocao ? '' : '1' })} />
            <Chip icon="checkmark-circle" label="Só disponíveis" active={!!f.disponivel} onPress={() => setF({ ...f, disponivel: f.disponivel ? '' : '1' })} />
          </View>
          <Button title="Ver resultados" onPress={() => setFiltros(false)} />
          <View style={{ height: 10 }} />
          <Button title="Limpar filtros" kind="ghost" onPress={() => setF(VAZIO)} />
        </ScrollView>
      </Sheet>
    </View>
  );
}
