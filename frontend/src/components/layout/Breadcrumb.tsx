import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { useBreadcrumbStore } from '../../lib/breadcrumbs';

export function Breadcrumb() {
  const items = useBreadcrumbStore((state) => state.items);
  const { t } = useI18n();
  if (items.length === 0) return null;
  return (
    <nav className="breadcrumb" aria-label={t('nav.breadcrumb')}>
      <ol>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${index}-${item.label}`}>
              {item.to && !last ? (
                <Link to={item.to}>{item.label}</Link>
              ) : (
                <span aria-current={last ? 'page' : undefined}>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
