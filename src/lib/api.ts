import type { TikTokCashPayApi } from './backend';
import { isConfigured, isDemoMode } from './config';
import { LocalBackend } from './localBackend';
import { SupabaseBackend } from './supabaseBackend';

// Sem configuração válida a aplicação mostra um aviso; o backend local evita
// construir um cliente Supabase sem URL.
export const api: TikTokCashPayApi = isConfigured && !isDemoMode ? new SupabaseBackend() : new LocalBackend();
