import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useOptionalI18n } from '../lib/i18n';
import { Alert, Button, Modal } from './ui';

const DISMISS_PREFIX = 'tiktokcashpay.kycPromptDismissed.';

export function VerificationPrompt() {
  const { user } = useAuth();
  const i18n = useOptionalI18n();
  const t = i18n?.t ?? ((key: string) => key);
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user || user.isStaff || user.kyc_status === 'verified') return;
    if (location.pathname === '/app/verificacao') return;
    try {
      if (window.localStorage.getItem(`${DISMISS_PREFIX}${user.id}`) === '1') return;
    } catch {
      // O aviso continua disponível quando o armazenamento está bloqueado.
    }
    setOpen(true);
  }, [location.pathname, user]);

  function dismiss() {
    try {
      if (user) window.localStorage.setItem(`${DISMISS_PREFIX}${user.id}`, '1');
    } catch {
      // Ignorar armazenamento bloqueado.
    }
    setOpen(false);
  }

  if (!user || user.isStaff || user.kyc_status === 'verified') return null;

  return (
    <Modal
      open={open}
      onClose={dismiss}
      title={t('kyc.prompt.title')}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={dismiss}>{t('kyc.prompt.later')}</Button>
          <Button
            type="button"
            onClick={() => {
              dismiss();
              navigate('/app/verificacao');
            }}
          >
            <ShieldCheck className="h-4 w-4" /> {t('kyc.prompt.verify')}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-slate-600">
        <Alert tone="warning" title={t('kyc.prompt.free')}>
          <p>{t('kyc.prompt.body')}</p>
        </Alert>
        <ul className="space-y-2 text-xs leading-5 text-slate-500">
          <li>• Link público do perfil TikTok e fotografia de perfil.</li>
          <li>• Documento de identidade legível, com máximo de 5 MB.</li>
          <li>• Pagamentos e transações através da AIRTM e instituições parceiras.</li>
        </ul>
        <p className="text-xs leading-5 text-slate-500">
          Pode descartar este aviso. Sem verificação, a conta continua disponível, mas não recebe ganhos nem pode
          levantar saldo.
        </p>
      </div>
    </Modal>
  );
}
