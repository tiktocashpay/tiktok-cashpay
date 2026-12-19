import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

interface HistoryState {
  idx?: number;
}

/**
 * Volta à entrada anterior do histórico apenas quando ela pertence à aplicação.
 * Numa entrada direta (por exemplo, um link externo), usa a rota de fallback.
 */
export function useSafeBack(fallback: string) {
  const navigate = useNavigate();

  return useCallback(() => {
    const state = window.history.state as HistoryState | null;
    if (typeof state?.idx === 'number' && state.idx > 0) {
      navigate(-1);
      return;
    }
    navigate(fallback, { replace: true });
  }, [fallback, navigate]);
}
