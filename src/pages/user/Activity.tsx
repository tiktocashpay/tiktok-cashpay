import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Gift, Play } from 'lucide-react';
import type { ActivityEvent, DistributionEvent } from '../../types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { Shell } from '../../components/Shell';
import { Alert, Badge, Button, Card, EmptyState, SectionTitle, Spinner } from '../../components/ui';

const EVENT_LABEL: Record<DistributionEvent, string> = {
  start: 'Início',
  complete: 'Concluído',
  abandon: 'Abandonado',
  complaint: 'Reclamação',
};

const EVENT_TONE: Record<DistributionEvent, 'info' | 'success' | 'neutral' | 'warning'> = {
  start: 'info',
  complete: 'success',
  abandon: 'neutral',
  complaint: 'warning',
};

export function Activity() {
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .myActivity(100)
      .then((rows) => {
        if (active) setEvents(rows);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Não foi possível carregar a atividade.');
          setEvents([]);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (events === null) {
    return (
      <Shell>
        <Spinner />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Atividade</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Histórico de anúncios vistos com os eventos que a plataforma consegue confirmar. Os registos ficam
            associados a este dispositivo quando tem sessão iniciada.
          </p>
        </div>
        <Link to="/ver">
          <Button size="sm">
            <Play className="h-4 w-4" /> Ver anúncios
          </Button>
        </Link>
      </div>

      {error && (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card className="p-5">
          <SectionTitle title="Anúncios vistos" description="Eventos registados pela distribuição da PUBLYX." />
          {events.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="Ainda não há atividade registada"
              description="Assista a um anúncio aprovado para começar o histórico. Só os eventos que o player consegue medir são registados."
              action={
                <Link to="/ver">
                  <Button size="sm" variant="secondary">
                    Abrir audiência
                  </Button>
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {events.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <Link to={`/anuncio/${event.ad_id}`} className="truncate font-medium text-navy-900 hover:underline">
                      {event.ad_title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {event.store_name} · {formatDateTime(event.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {event.watched_seconds > 0 && (
                      <span className="text-xs text-slate-500">{event.watched_seconds}s vistos</span>
                    )}
                    <Badge label={EVENT_LABEL[event.event]} tone={EVENT_TONE[event.event]} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <Gift className="h-4 w-4" /> Recompensas
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Os valores validados pela equipa são declarados na carteira. Pode pedir levantamento até 100 USD por
              pedido, sem taxa, com decisão em até 48 horas.
            </p>
            <Link to="/app/carteira" className="mt-3 inline-block text-xs font-semibold text-navy-900 underline">
              Abrir carteira
            </Link>
            <p className="mt-3 text-xs text-slate-500">
              Não é prometida qualquer recompensa por visualizações que a plataforma não consiga medir.
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-semibold text-navy-900">Atividade em validação</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Um evento pode demorar alguns instantes a aparecer. Se o anúncio estiver indisponível, a visualização
              não conta como concluída.
            </p>
          </Card>
        </div>
      </div>
    </Shell>
  );
}
