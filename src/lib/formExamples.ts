import { useI18n } from './i18n';
import { formExamples } from './formCopy';

export function useFormExamples(country?: string | null) {
  const { lang } = useI18n();
  return formExamples(lang, country);
}
