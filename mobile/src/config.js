import { Platform } from 'react-native';

/**
 * URL do servidor (backend).
 * - Build de produção / APK: defina EXPO_PUBLIC_API_URL (ex.: https://marketplace-telemoveis.onrender.com).
 * - Versão web da app (servida pelo próprio backend em /app): usa o mesmo endereço do site.
 * - Desenvolvimento: emulador Android 10.0.2.2:4000; telemóvel físico → IP do computador (ver .env.example).
 */
const fromEnv = process.env.EXPO_PUBLIC_API_URL;
const fromWeb = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '';
export const API_URL = (fromEnv || fromWeb || 'http://10.0.2.2:4000').replace(/\/$/, '');
