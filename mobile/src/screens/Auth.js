import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Button, Field, Input } from '../components';
import { C, S } from '../theme';
import { useApp } from '../state';

function Shell({ title, sub, children }) {
  return (
    <KeyboardAvoidingView style={S.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 22, paddingTop: 28 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={[C.primary, C.primaryDark]} style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
          <Ionicons name="phone-portrait" size={28} color="#fff" />
        </LinearGradient>
        <Text style={S.h1}>{title}</Text>
        <Text style={[S.muted, { marginTop: 6, marginBottom: 24, fontSize: 14 }]}>{sub}</Text>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Erro = ({ texto }) => (texto
  ? <View style={{ backgroundColor: C.badSoft, borderRadius: 12, padding: 12, marginBottom: 14, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
    <Ionicons name="alert-circle" size={18} color={C.bad} /><Text style={{ color: C.bad, fontWeight: '700', flex: 1 }}>{texto}</Text></View>
  : null);

function Senha({ value, onChangeText, ...p }) {
  const [ver, setVer] = useState(false);
  return (
    <View>
      <Input value={value} onChangeText={onChangeText} secureTextEntry={!ver} style={{ paddingRight: 46 }} {...p} />
      <Pressable onPress={() => setVer(!ver)} hitSlop={10} accessibilityLabel={ver ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'} style={{ position: 'absolute', right: 14, top: 13 }}>
        <Ionicons name={ver ? 'eye-off-outline' : 'eye-outline'} size={21} color={C.slate} />
      </Pressable>
    </View>
  );
}

export function Login({ navigation }) {
  const { login } = useApp();
  const [email, setEmail] = useState(''); const [senha, setSenha] = useState(''); const [erro, setErro] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setErro(''); setBusy(true);
    try { await login(email.trim().toLowerCase(), senha); navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'); } catch (e) { setErro(e.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Bem-vindo de volta" sub="Inicie sessão para comprar e acompanhar as suas encomendas.">
      <Erro texto={erro} />
      <Field label="E-mail"><Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="o.seu@email.com" onSubmitEditing={go} /></Field>
      <Field label="Palavra-passe"><Senha value={senha} onChangeText={setSenha} autoComplete="password" placeholder="••••••••" onSubmitEditing={go} /></Field>
      <Button title="Entrar" onPress={go} loading={busy} disabled={!email || !senha} />
      <View style={{ height: 12 }} /><Button title="Criar conta" kind="ghost" onPress={() => navigation.replace('Registo')} />
    </Shell>
  );
}

export function Registo({ navigation }) {
  const { registar } = useApp();
  const [f, setF] = useState({ nome: '', email: '', telefone: '', senha: '' }); const [erros, setErros] = useState({}); const [erro, setErro] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const go = async () => {
    setErro(''); setErros({}); setBusy(true);
    try { await registar({ ...f, email: f.email.trim().toLowerCase() }); navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'); }
    catch (e) { setErro(e.message); const m = {}; (e.campos || []).forEach((c) => { m[c.campo] = c.mensagem; }); setErros(m); } finally { setBusy(false); }
  };
  return (
    <Shell title="Criar conta" sub="É rápido. Só precisa de um telefone e e-mail.">
      <Erro texto={erro} />
      <Field label="Nome completo" error={erros.nome}><Input value={f.nome} onChangeText={set('nome')} autoComplete="name" /></Field>
      <Field label="E-mail" error={erros.email}><Input value={f.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" /></Field>
      <Field label="Telefone" error={erros.telefone}><Input value={f.telefone} onChangeText={set('telefone')} keyboardType="phone-pad" placeholder="923456789" autoComplete="tel" /></Field>
      <Field label="Palavra-passe (mín. 8 caracteres)" error={erros.senha}><Senha value={f.senha} onChangeText={set('senha')} /></Field>
      <Button title="Criar conta" onPress={go} loading={busy} disabled={!f.nome || !f.email || !f.telefone || f.senha.length < 8} />
      <View style={{ height: 12 }} /><Button title="Já tenho conta" kind="ghost" onPress={() => navigation.replace('Login')} />
    </Shell>
  );
}
