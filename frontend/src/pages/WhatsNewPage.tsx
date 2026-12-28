import { systemApi } from '../api/endpoints';
import { ReleaseNotesView } from '../components/ReleaseNotesView';
import { AsyncContent, EmptyState, PageHeader } from '../components/ui';
import { useI18n } from '../i18n';
import { useBreadcrumbs } from '../lib/breadcrumbs';
import { versionLabel } from '../lib/updates';
import { useAsync } from '../lib/useAsync';

/** Novità delle ultime versioni (da CHANGELOG.md): nessun permesso richiesto, basta essere autenticati. */
export function WhatsNewPage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('whatsNew.title') }]);
  const state = useAsync(() => systemApi.releaseNotes(10), []);

  return (
    <section>
      <PageHeader title={t('whatsNew.title')} subtitle={t('whatsNew.subtitle')} />
      <AsyncContent state={state}>
        {(data) => (
          <>
            <p className="text-muted" data-testid="whats-new-installed">
              {t('whatsNew.installed', { version: versionLabel(data.current_version) })}
            </p>
            {lang !== 'it' && <p className="text-muted text-small">{t('whatsNew.languageNote')}</p>}
            {data.releases.length === 0 ? (
              <EmptyState>{t('whatsNew.empty')}</EmptyState>
            ) : (
              <div className="release-list">
                {data.releases.map((release) => (
                  <ReleaseNotesView key={release.version} release={release} current={release.version === data.current_version} />
                ))}
              </div>
            )}
          </>
        )}
      </AsyncContent>
    </section>
  );
}
