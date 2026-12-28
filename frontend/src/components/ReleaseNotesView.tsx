import type { ReleaseNotes, ReleaseSection } from '../api/types';
import { useI18n, type MessageKey } from '../i18n';
import { formatDate } from '../lib/dates';
import { versionLabel } from '../lib/updates';

const SECTION_LABEL: Record<Exclude<ReleaseSection['type'], 'other'>, MessageKey> = {
  added: 'whatsNew.section.added',
  changed: 'whatsNew.section.changed',
  fixed: 'whatsNew.section.fixed',
  removed: 'whatsNew.section.removed',
};

/** Note di una versione: sezioni e voci come testo semplice (mai HTML). */
export function ReleaseNotesView({ release, current }: { release: ReleaseNotes; current?: boolean }) {
  const { t, lang } = useI18n();
  return (
    <article className="panel release" data-testid={`release-${release.version}`}>
      <div className="panel-header">
        <h2>
          {t('whatsNew.release', { version: versionLabel(release.version) })}
          {current && (
            <>
              {' '}
              <span className="badge badge-success" data-testid="release-current">
                {t('whatsNew.current')}
              </span>
            </>
          )}
        </h2>
        {release.date && <span className="text-muted">{t('whatsNew.releasedOn', { date: formatDate(release.date, lang) })}</span>}
      </div>
      {release.sections.map((section) => (
        <section className="release-section" key={section.title}>
          <h4>{section.type === 'other' ? section.title : t(SECTION_LABEL[section.type])}</h4>
          <ul>
            {section.items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
