import { i18n } from '@operon/locales';

function getActiveLocale(): string {
  const loc = String(i18n.global.locale.value || '').trim();
  return loc || 'en-US';
}

export function useDateFormat() {
  function formatDate(
    dateStr?: null | string,
    options?: Intl.DateTimeFormatOptions,
  ): string {
    if (!dateStr) return '—';
    try {
      const defaultOptions: Intl.DateTimeFormatOptions = {
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        month: '2-digit',
        year: 'numeric',
      };
      return new Date(dateStr).toLocaleString(
        getActiveLocale(),
        options || defaultOptions,
      );
    } catch {
      return dateStr;
    }
  }

  function formatDateOnly(dateStr?: null | string): string {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString(getActiveLocale());
    } catch {
      return dateStr;
    }
  }

  return {
    formatDate,
    formatDateOnly,
  };
}
