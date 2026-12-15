import type { PublyxApi } from './backend';
import { isDemoMode } from './config';
import { LocalBackend } from './localBackend';
import { SupabaseBackend } from './supabaseBackend';

export const api: PublyxApi = isDemoMode ? new LocalBackend() : new SupabaseBackend();
