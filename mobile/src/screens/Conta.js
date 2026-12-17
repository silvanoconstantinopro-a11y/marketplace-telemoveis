import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Empty, ErrorView, Field, Input, Loading, ProductCard, ScreenHeader, SelectField } from '../components';
import { C, S, shadow, useW } from '../theme';
import { api } from '../api';
import { useLoad } from '../hooks';
import { useApp } from '../state';
import { useDialog } from '../dialog';

const Item = ({ icon, title, sub, badge, onPress }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [S.card, S.row, { marginBottom: 10, gap: 14, padding: 14, opacity: pressed ? 0.9 : 1 }]}>
    <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={21} color={C.primary} /></View>
    <View style={{ flex: 1 }}><Text style={S.h3}>{title}</Text>{!!sub && <Text style={S.muted}>{sub}</Text>}</View>
    {badge > 0 && <View style={{ backgroundColor: C.accent, borderRadius: 99, minWidth: 24, height: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}><Text style={{ fontWeight: '800', color: C.accentInk, fontSize: 12 }}>{badge}</Text></View>}
    <Ionicons name="chevron-forward" size={18} color={C.mute} />
  </Pressable>
);

export function Conta({ navigation }) {
  const { user, sair, naoLidas, refreshNotifs } = useApp();
  const insets = useSafeAreaInsets();
  useFocusEffect(useCallback(() => { if (user) refreshNotifs(); }, [user, refreshNotifs]));
  if (!user) return (
    <View style={S.screen}>
      <ScreenHeader title="Minha conta" />
      <Empty icon="person-circle-outline" title="Entre na sua conta" text="Veja encomendas, moradas e favoritos." action={<View style={{ gap: 10, alignSelf: 'stretch' }}><Button title="Entrar" onPress={() => navigation.navigate('Login')} /><Button title="Criar conta" kind="ghost" onPress={() => navigation.navigate('Registo')} /></View>} />
    </View>
  );
  return (
    <ScrollView style={S.screen} contentContainerStyle={{ paddingBottom: 30 }}>
      <LinearGradient colors={[C.primaryDark, C.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: insets.top + 22, paddingHorizontal: 18, paddingBottom: 26, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, marginBottom: 18 }}>
        <View style={[S.row, { gap: 14 }]}>
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(255,255,255,.2)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{user.nome.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }} numberOfLines={1}>{user.nome}</Text>
            <Text style={{ color: 'rgba(255,255,255,.8)', marginTop: 2 }} numberOfLines={1}>{user.email}</Text>
          </View>
        </View>
      </LinearGradient>
      <View style={{ paddingHorizontal: 16 }}>
        <Item icon="receipt-outline" title="Minhas encomendas" sub="Acompanhe o estado de cada compra" onPress={() => navigation.navigate('Encomendas')} />
        <Item icon="location-outline" title="Endereços" sub="Onde recebe as encomendas" onPress={() => navigation.navigate('Enderecos')} />
        <Item icon="heart-outline" title="Favoritos" onPress={() => navigation.navigate('Favoritos')} />
        <Item icon="notifications-outline" title="Notificações" badge={naoLidas} onPress={() => navigation.navigate('Notificacoes')} />
        <Item icon="person-outline" title="Perfil e palavra-passe" onPress={() => navigation.navigate('Perfil')} />
        <Item icon="help-buoy-outline" title="Ajuda e suporte" onPress={() => navigation.navigate('Ajuda')} />
        <View style={{ height: 8 }} /><Button title="Terminar sessão" kind="ghost" icon="log-out-outline" onPress={sair} />
      </View>
    </ScrollView>
  );
}

export function Enderecos({ navigation }) {
  const dialog = useDialog();
  const { data, loading, error, reload } = useLoad(() => api.get('/me/enderecos'));
  useFocusEffect(useCallback(() => { reload(true); }, [reload]));
  if (loading && !data) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;
  const del = async (e) => {
    const ok = await dialog.confirm('Remover morada?', e.rotulo, { ok: 'Remover', cancel: 'Não', destructive: true });
    if (!ok) return;
    try { await api.del(`/me/enderecos/${e.id}`); reload(true); } catch (x) { dialog.alert('Erro', x.message); }
  };
  return (
    <ScrollView style={S.screen} contentContainerStyle={{ padding: 16, gap: 12 }}>
      {!data.length && <Empty icon="location-outline" title="Sem moradas" text="Adicione a sua primeira morada de entrega." />}
      {data.map((e) => (
        <View key={e.id} style={[S.card, { gap: 4 }]}>
          <View style={S.between}>
            <Text style={S.h3}>{e.rotulo}{e.principal ? ' · principal' : ''}</Text>
            <View style={S.row}>
              <Pressable onPress={() => navigation.navigate('EnderecoForm', { endereco: e })}><Text style={{ color: C.primary, fontWeight: '700' }}>Editar</Text></Pressable>
              <Pressable style={{ marginLeft: 16 }} onPress={() => del(e)}><Text style={{ color: C.bad, fontWeight: '700' }}>Remover</Text></Pressable>
            </View>
          </View>
          <Text style={S.text}>{e.destinatario} · {e.telefone}</Text>
          <Text style={S.muted}>{[e.bairro, e.comuna, e.municipio, e.provincia].filter(Boolean).join(', ')}</Text>
        </View>
      ))}
      <Button title="Adicionar morada" icon="add" onPress={() => navigation.navigate('EnderecoForm')} />
    </ScrollView>
  );
}

export function EnderecoForm({ route, navigation }) {
  const ed = route.params?.endereco; const { user } = useApp();
  const dialog = useDialog();
  const [f, setF] = useState({ rotulo: ed?.rotulo || 'Casa', destinatario: ed?.destinatario || user?.nome || '', telefone: ed?.telefone || user?.telefone || '', provincia_id: ed?.provincia_id || '', municipio_id: ed?.municipio_id || '', comuna_id: ed?.comuna_id || '', bairro: ed?.bairro || '', referencia: ed?.referencia || '', principal: ed?.principal || false });
  const [provs, setProvs] = useState([]); const [muns, setMuns] = useState([]); const [coms, setComs] = useState([]); const [busy, setBusy] = useState(false); const [erros, setErros] = useState({});
  useEffect(() => { api.get('/locations/provincias').then(setProvs).catch(() => {}); }, []);
  useEffect(() => { setMuns([]); if (f.provincia_id) api.get(`/locations/provincias/${f.provincia_id}/municipios`).then(setMuns).catch(() => {}); }, [f.provincia_id]);
  useEffect(() => { setComs([]); if (f.municipio_id) api.get(`/locations/municipios/${f.municipio_id}/comunas`).then(setComs).catch(() => {}); }, [f.municipio_id]);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const save = async () => {
    setBusy(true); setErros({});
    const body = { ...f, provincia_id: Number(f.provincia_id), municipio_id: Number(f.municipio_id), comuna_id: f.comuna_id ? Number(f.comuna_id) : null, bairro: f.bairro || null, referencia: f.referencia || null };
    try { if (ed) await api.put(`/me/enderecos/${ed.id}`, body); else await api.post('/me/enderecos', body); navigation.goBack(); }
    catch (e) { const m = {}; (e.campos || []).forEach((c) => { m[c.campo] = c.mensagem; }); setErros(m); if (!e.campos) dialog.alert('Erro', e.message); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={S.screen} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Field label="Nome da morada"><Input value={f.rotulo} onChangeText={set('rotulo')} placeholder="Casa, Trabalho…" /></Field>
      <Field label="Quem recebe" error={erros.destinatario}><Input value={f.destinatario} onChangeText={set('destinatario')} /></Field>
      <Field label="Telefone" error={erros.telefone}><Input value={f.telefone} onChangeText={set('telefone')} keyboardType="phone-pad" /></Field>
      <SelectField label="Província" value={f.provincia_id} options={provs} onSelect={(v) => setF((s) => ({ ...s, provincia_id: v, municipio_id: '', comuna_id: '' }))} />
      <SelectField label="Município" value={f.municipio_id} options={muns} disabled={!f.provincia_id} onSelect={(v) => setF((s) => ({ ...s, municipio_id: v, comuna_id: '' }))} />
      {coms.length > 0 && <SelectField label="Comuna" value={f.comuna_id} options={coms} onSelect={set('comuna_id')} />}
      <Field label="Bairro"><Input value={f.bairro} onChangeText={set('bairro')} /></Field>
      <Field label="Ponto de referência"><Input value={f.referencia} onChangeText={set('referencia')} placeholder="Ex.: ao lado da escola" /></Field>
      <Pressable onPress={() => set('principal')(!f.principal)} style={[S.row, { marginBottom: 20, gap: 10 }]}>
        <Ionicons name={f.principal ? 'checkbox' : 'square-outline'} size={24} color={C.primary} /><Text style={S.text}>Usar como morada principal</Text>
      </Pressable>
      <Button title="Guardar morada" onPress={save} loading={busy} disabled={!f.destinatario || !f.telefone || !f.provincia_id || !f.municipio_id} />
    </ScrollView>
  );
}

export function Favoritos({ navigation }) {
  const W = useW();
  const { data, loading, error, reload } = useLoad(() => api.get('/me/favoritos'));
  useFocusEffect(useCallback(() => { reload(true); }, [reload]));
  if (loading && !data) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;
  const cardW = (W - 16 * 2 - 12) / 2;
  return (
    <FlatList style={S.screen} data={data} numColumns={2} keyExtractor={(p) => String(p.id)} contentContainerStyle={{ padding: 16 }} columnWrapperStyle={{ gap: 12 }} ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
      ListEmptyComponent={<Empty icon="heart-outline" title="Sem favoritos" text="Toque no coração de um produto para o guardar aqui." />}
      renderItem={({ item }) => <ProductCard p={item} width={cardW} onPress={() => navigation.navigate('Produto', { id: item.id })} />} />
  );
}

export function Notificacoes() {
  const { refreshNotifs } = useApp();
  const { data, loading, error, reload } = useLoad(() => api.get('/me/notificacoes'));
  useEffect(() => { if (data?.nao_lidas) api.post('/me/notificacoes/ler').then(refreshNotifs).catch(() => {}); }, [data, refreshNotifs]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorView message={error} onRetry={reload} />;
  return (
    <FlatList style={S.screen} data={data.itens} keyExtractor={(n) => String(n.id)} contentContainerStyle={{ padding: 16, gap: 10 }}
      ListEmptyComponent={<Empty icon="notifications-outline" title="Sem notificações" text="Avisos sobre as suas encomendas aparecem aqui." />}
      renderItem={({ item: n }) => (
        <View style={[S.card, !n.lida && { borderColor: C.accent, borderWidth: 2 }]}>
          <Text style={S.h3}>{n.titulo}</Text>
          {!!n.mensagem && <Text style={S.text}>{n.mensagem}</Text>}
          <Text style={[S.muted, { marginTop: 4 }]}>{new Date(n.criado_em).toLocaleString('pt-AO')}</Text>
        </View>
      )} />
  );
}

export function Perfil() {
  const { user, setUser } = useApp();
  const dialog = useDialog();
  const [nome, setNome] = useState(user.nome); const [telefone, setTelefone] = useState(user.telefone || ''); const [atual, setAtual] = useState(''); const [nova, setNova] = useState(''); const [busy, setBusy] = useState(false);
  const salvar = async () => { setBusy(true); try { const u = await api.put('/auth/me', { nome, telefone }); setUser({ ...user, ...u }); dialog.toast('Perfil guardado'); } catch (e) { dialog.alert('Erro', e.message); } finally { setBusy(false); } };
  const senha = async () => { try { await api.put('/auth/password', { senha_actual: atual, nova_senha: nova }); setAtual(''); setNova(''); dialog.toast('Palavra-passe alterada'); } catch (e) { dialog.alert('Erro', e.message); } };
  return (
    <ScrollView style={S.screen} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Field label="Nome"><Input value={nome} onChangeText={setNome} /></Field>
      <Field label="Telefone"><Input value={telefone} onChangeText={setTelefone} keyboardType="phone-pad" /></Field>
      <Button title="Guardar perfil" onPress={salvar} loading={busy} />
      <Text style={[S.h2, { marginTop: 30, marginBottom: 12 }]}>Alterar palavra-passe</Text>
      <Field label="Palavra-passe actual"><Input value={atual} onChangeText={setAtual} secureTextEntry /></Field>
      <Field label="Nova palavra-passe (mín. 8)"><Input value={nova} onChangeText={setNova} secureTextEntry /></Field>
      <Button title="Alterar palavra-passe" kind="ghost" onPress={senha} disabled={!atual || nova.length < 8} />
    </ScrollView>
  );
}

export function Ajuda({ route }) {
  const encomendaId = route.params?.encomendaId;
  const dialog = useDialog();
  const [assunto, setAssunto] = useState(''); const [mensagem, setMensagem] = useState(''); const [busy, setBusy] = useState(false);
  const lista = useLoad(() => api.get('/me/reclamacoes'));
  const enviar = async () => {
    setBusy(true);
    try {
      await api.post('/me/reclamacoes', { assunto, mensagem, encomenda_id: encomendaId || null });
      setAssunto(''); setMensagem(''); dialog.toast('Mensagem enviada. Vamos responder em breve.'); lista.reload(true);
    } catch (e) { dialog.alert('Erro', e.message); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={S.screen} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={S.h2}>Fale connosco</Text>
      <Text style={[S.muted, { marginBottom: 14 }]}>{encomendaId ? 'Descreva o problema com esta encomenda.' : 'Dúvidas, problemas com compras ou sugestões.'}</Text>
      <Field label="Assunto"><Input value={assunto} onChangeText={setAssunto} /></Field>
      <Field label="Mensagem"><Input value={mensagem} onChangeText={setMensagem} multiline style={{ minHeight: 110, textAlignVertical: 'top' }} /></Field>
      <Button title="Enviar" icon="send" onPress={enviar} loading={busy} disabled={assunto.length < 3 || mensagem.length < 10} />
      <Text style={[S.h2, { marginTop: 30, marginBottom: 10 }]}>As minhas mensagens</Text>
      {(lista.data || []).length === 0 && <Text style={S.muted}>Ainda não enviou mensagens.</Text>}
      {(lista.data || []).map((r) => (
        <View key={r.id} style={[S.card, { marginBottom: 10, gap: 4 }]}>
          <Text style={S.h3}>{r.assunto}</Text>
          <Text style={S.muted}>{r.estado.replace('_', ' ')}{r.encomenda_codigo ? ` · ${r.encomenda_codigo}` : ''}</Text>
          <Text style={S.text}>{r.mensagem}</Text>
          {!!r.resposta && <View style={{ backgroundColor: C.primarySoft, padding: 12, borderRadius: 12, marginTop: 6 }}><Text style={{ fontWeight: '700', color: C.primary }}>Resposta</Text><Text style={S.text}>{r.resposta}</Text></View>}
        </View>
      ))}
    </ScrollView>
  );
}
