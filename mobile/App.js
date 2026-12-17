import React from 'react';
import { Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/state';
import { DialogProvider } from './src/dialog';
import { Loading } from './src/components';
import { C, MAXW, shadow } from './src/theme';
import { Login, Registo } from './src/screens/Auth';
import Home from './src/screens/Home';
import Explorar from './src/screens/Explorar';
import Produto from './src/screens/Produto';
import Carrinho from './src/screens/Carrinho';
import Checkout from './src/screens/Checkout';
import Pagamento from './src/screens/Pagamento';
import { Encomendas, EncomendaDetalhe } from './src/screens/Encomendas';
import { Conta, Enderecos, EnderecoForm, Favoritos, Notificacoes, Perfil, Ajuda } from './src/screens/Conta';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const tema = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.paper, primary: C.primary, card: C.surface, text: C.ink, border: C.line } };

const ICONES = { 'Início': 'home', Explorar: 'search', Carrinho: 'bag-handle', Conta: 'person' };
const tabIcon = (nome) => ({ focused, color }) => <Ionicons name={focused ? ICONES[nome] : `${ICONES[nome]}-outline`} size={23} color={color} />;

function Tabs() {
  const { cart } = useApp();
  return (
    <Tab.Navigator screenOptions={{
      headerShown: false, tabBarActiveTintColor: C.primary, tabBarInactiveTintColor: C.mute,
      tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
      tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line, paddingTop: 4 },
      tabBarBadgeStyle: { backgroundColor: C.accent, color: C.accentInk, fontWeight: '800' },
    }}>
      <Tab.Screen name="Início" component={Home} options={{ tabBarIcon: tabIcon('Início') }} />
      <Tab.Screen name="Explorar" component={Explorar} options={{ tabBarIcon: tabIcon('Explorar') }} />
      <Tab.Screen name="Carrinho" component={Carrinho} options={{ tabBarIcon: tabIcon('Carrinho'), tabBarBadge: cart.quantidade_total || undefined }} />
      <Tab.Screen name="Conta" component={Conta} options={{ tabBarIcon: tabIcon('Conta') }} />
    </Tab.Navigator>
  );
}

function Root() {
  const { ready } = useApp();
  if (!ready) return <Loading />;
  const header = {
    headerTintColor: C.ink, headerStyle: { backgroundColor: C.paper }, headerShadowVisible: false,
    headerTitleStyle: { fontWeight: '800', fontSize: 17 }, headerBackTitleVisible: false, contentStyle: { backgroundColor: C.paper },
  };
  return (
    <NavigationContainer theme={tema} documentTitle={{ formatter: () => 'Marketplace de Telemóveis' }}>
      <Stack.Navigator screenOptions={header}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen name="Produto" component={Produto} options={{ title: '' }} />
        <Stack.Screen name="Checkout" component={Checkout} options={{ title: 'Finalizar compra' }} />
        <Stack.Screen name="Pagamento" component={Pagamento} options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="Encomendas" component={Encomendas} options={{ title: 'Minhas encomendas' }} />
        <Stack.Screen name="EncomendaDetalhe" component={EncomendaDetalhe} options={{ title: 'Encomenda' }} />
        <Stack.Screen name="Enderecos" component={Enderecos} options={{ title: 'Endereços' }} />
        <Stack.Screen name="EnderecoForm" component={EnderecoForm} options={{ title: 'Morada' }} />
        <Stack.Screen name="Favoritos" component={Favoritos} options={{ title: 'Favoritos' }} />
        <Stack.Screen name="Notificacoes" component={Notificacoes} options={{ title: 'Notificações' }} />
        <Stack.Screen name="Perfil" component={Perfil} options={{ title: 'Perfil' }} />
        <Stack.Screen name="Ajuda" component={Ajuda} options={{ title: 'Ajuda e suporte' }} />
        <Stack.Screen name="Login" component={Login} options={{ presentation: 'modal', title: '' }} />
        <Stack.Screen name="Registo" component={Registo} options={{ presentation: 'modal', title: '' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

/** Na versão web, a app aparece centrada com a largura de um telemóvel. */
function Frame({ children }) {
  if (Platform.OS !== 'web') return children;
  return (
    <View style={{ flex: 1, backgroundColor: '#dfe5ee', alignItems: 'center' }}>
      <View style={[{ flex: 1, width: '100%', maxWidth: MAXW, backgroundColor: C.paper, overflow: 'hidden' }, shadow(2)]}>{children}</View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <DialogProvider>
          <StatusBar style="dark" />
          <Frame><Root /></Frame>
        </DialogProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
