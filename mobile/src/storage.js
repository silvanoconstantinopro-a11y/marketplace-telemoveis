import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/* Guarda a sessão de forma segura no telemóvel (SecureStore) e em localStorage na versão web. */
const web = {
  get: async (k) => { try { return window.localStorage.getItem(k); } catch { return null; } },
  set: async (k, v) => { try { window.localStorage.setItem(k, v); } catch { /* modo privado */ } },
  del: async (k) => { try { window.localStorage.removeItem(k); } catch { /* ignore */ } },
};
const native = {
  get: (k) => SecureStore.getItemAsync(k),
  set: (k, v) => SecureStore.setItemAsync(k, v),
  del: (k) => SecureStore.deleteItemAsync(k),
};
export const storage = Platform.OS === 'web' ? web : native;
