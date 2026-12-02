import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { Loading, PageHeader } from '../../components/ui';
import { loadGuide, type Guide } from '../../guide';
import { renderGuideSection } from '../../guide/render';
import { highlightHtml, searchGuide, searchTerms } from '../../guide/search';
import { useI18n } from '../../i18n';
import { useBreadcrumbs } from '../../lib/breadcrumbs';
import '../../guide/guide.css';

/** Sezione in cima alla finestra di lettura, per evidenziarla nell'indice (scroll-spy). `signature` cambia con l'insieme delle sezioni. */
function useActiveSection(signature: string, enabled: boolean): string | null {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === 'undefined') return undefined;
    const elements = Array.from(document.querySelectorAll<HTMLElement>('.guide-section'));
    const order = elements.map((element) => element.dataset.section ?? '');
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.section ?? '';
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        const first = order.find((id) => visible.has(id));
        if (first) setActive(first);
      },
      { rootMargin: '-72px 0px -60% 0px' },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [enabled, signature]);
  return active;
}

interface LoadState {
  key: string;
  guide?: Guide;
  failed?: boolean;
}

export function GuidePage() {
  const { t, lang } = useI18n();
  useBreadcrumbs([{ label: t('guide.title') }]);
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [loaded, setLoaded] = useState<LoadState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('is-guide');
    return () => document.documentElement.classList.remove('is-guide');
  }, []);

  // La guida segue la lingua dell'interfaccia; i sorgenti (Markdown) sono caricati a richiesta
  const loadKey = `${lang}:${attempt}`;
  useEffect(() => {
    let cancelled = false;
    loadGuide(lang).then(
      (guide) => !cancelled && setLoaded({ key: loadKey, guide }),
      () => !cancelled && setLoaded({ key: loadKey, failed: true }),
    );
    return () => {
      cancelled = true;
    };
  }, [lang, loadKey]);
  const guide = loaded?.key === loadKey ? (loaded.guide ?? null) : null;
  const failed = loaded?.key === loadKey && loaded.failed === true;

  const terms = useMemo(() => searchTerms(query), [query]);
  const results = useMemo(() => (guide && terms.length > 0 ? searchGuide(guide.sections, query) : null), [guide, terms, query]);
  const visible = useMemo(() => {
    if (!guide) return [];
    if (!results) return guide.sections;
    const ids = new Set(results.map((result) => result.id));
    return guide.sections.filter((section) => ids.has(section.id));
  }, [guide, results]);

  const rendered = useMemo(
    () => new Map((guide?.sections ?? []).map((section) => [section.id, renderGuideSection(section)])),
    [guide],
  );
  const active = useActiveSection(visible.map((section) => section.id).join('|'), guide !== null);
  const activeSection = visible.find((section) => section.id === active) ?? visible[0];

  // Vai all'ancora dell'indirizzo (apertura diretta, cambio lingua, pulsante indietro)
  const hash = location.hash;
  useEffect(() => {
    if (!guide || !hash) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (target) target.scrollIntoView({ block: 'start' });
  }, [guide, hash]);

  const setQuery = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  };

  /** Vai a un'ancora: se la ricerca in corso la nasconde, la ricerca viene azzerata. */
  const goTo = (id: string) => {
    const target = document.getElementById(id);
    setTocOpen(false);
    navigate({ pathname: location.pathname, search: target ? location.search : '', hash: `#${id}` });
    target?.scrollIntoView({ block: 'start' });
  };

  const onLinkClick = (event: MouseEvent<HTMLElement>) => {
    const anchor = (event.target as HTMLElement).closest('a');
    const href = anchor?.getAttribute('href');
    if (!anchor || !href || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    if (href.startsWith('#')) {
      event.preventDefault();
      goTo(decodeURIComponent(href.slice(1)));
    } else if (href.startsWith('/') && !href.startsWith('//')) {
      event.preventDefault();
      navigate(href);
    }
  };

  return (
    <section className="guide-page" id="guide-page-top">
      <PageHeader
        title={t('guide.title')}
        subtitle={t('guide.subtitle')}
        actions={
          <button type="button" className="btn guide-print" onClick={() => window.print()}>
            <Icon name="file" /> {t('guide.print')}
          </button>
        }
      />
      {failed ? (
        <div className="error-state" role="alert">
          <Icon name="alert" />
          <span>{t('guide.loadError')}</span>
          <button type="button" className="btn btn-sm" onClick={() => setAttempt(attempt + 1)}>
            {t('common.retry')}
          </button>
        </div>
      ) : !guide ? (
        <Loading />
      ) : (
        <div className="guide-layout">
          <aside className={tocOpen ? 'guide-side open' : 'guide-side'} onClick={onLinkClick}>
            <div className="guide-search" role="search">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('guide.searchPlaceholder')}
                aria-label={t('guide.search')}
                data-testid="guide-search"
              />
              {query && (
                <button type="button" className="btn-icon" onClick={() => setQuery('')} aria-label={t('guide.clearSearch')} title={t('guide.clearSearch')}>
                  <Icon name="x" size={16} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn guide-toc-toggle"
              aria-expanded={tocOpen}
              aria-controls="guide-toc"
              onClick={() => setTocOpen(!tocOpen)}
            >
              <Icon name="menu" size={16} /> {t('guide.tocToggle')}
            </button>
            <nav id="guide-toc" className="guide-toc" aria-label={t('guide.toc')} data-testid="guide-toc">
              <ol>
                {visible.map((section) => {
                  const current = section.id === activeSection?.id;
                  const subs = section.headings.filter((heading) => heading.level === 2 && heading.anchor);
                  return (
                    <li key={section.id}>
                      <a href={`#${section.id}`} aria-current={current ? 'location' : undefined} className={current ? 'active' : undefined}>
                        {section.title}
                      </a>
                      {current && subs.length > 0 && (
                        <ul aria-label={t('guide.sectionToc')}>
                          {subs.map((heading) => (
                            <li key={heading.anchor}>
                              <a href={`#${heading.anchor}`}>{heading.text}</a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
          </aside>

          <article className="guide-content" onClick={onLinkClick} data-testid="guide-content">
            {guide.hasFallback && (
              <p className="banner banner-info" role="status">
                {t('guide.fallbackNotice')}
              </p>
            )}
            {results && (
              <div className="guide-results" role="status" data-testid="guide-results">
                <p>
                  <strong>{t('guide.resultsCount', { count: results.length })}</strong>
                </p>
                {results.length === 0 ? (
                  <p className="text-muted">{t('guide.noResults', { query })}</p>
                ) : (
                  <ul>
                    {results.map((result) => (
                      <li key={result.id}>
                        <a href={`#${result.id}`}>{result.title}</a>
                        {result.headings.map((heading) => (
                          <span key={heading.anchor}>
                            {' · '}
                            <a href={`#${heading.anchor}`}>{heading.text}</a>
                          </span>
                        ))}
                        <span className="text-muted text-small guide-snippet"> {result.snippet}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {visible.map((section) => (
              <section key={section.id} className="guide-section" data-section={section.id}>
                <div
                  className="markdown guide-md"
                  lang={section.fallback ? 'it' : undefined}
                  dangerouslySetInnerHTML={{ __html: highlightHtml(rendered.get(section.id) ?? '', terms) }}
                />
                <a className="guide-top" href="#guide-page-top">
                  {t('guide.backToTop')}
                </a>
              </section>
            ))}
          </article>
        </div>
      )}
    </section>
  );
}
