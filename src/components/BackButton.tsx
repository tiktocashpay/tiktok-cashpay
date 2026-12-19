import { ArrowLeft } from 'lucide-react';
import { useSafeBack } from '../lib/useSafeBack';
import { Button } from './ui';

export function BackButton({
  fallback,
  label = 'Voltar',
  variant = 'ghost',
  className = '',
}: {
  fallback: string;
  label?: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  className?: string;
}) {
  const goBack = useSafeBack(fallback);

  return (
    <Button
      type="button"
      size="sm"
      variant={variant}
      className={className}
      onClick={goBack}
      aria-label={label}
    >
      <ArrowLeft className="h-4 w-4" /> {label}
    </Button>
  );
}
