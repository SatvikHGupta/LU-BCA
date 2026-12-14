import { Link } from 'react-router-dom';

// Shared header nav strip: full breadcrumb trail on desktop, compact
// middle-collapsed trail on narrow screens so labels never slice mid-word.
export default function BreadcrumbNav({ ancestors, backTo, backLabel }) {
  const hasCollapsedMiddle = ancestors.length > 2;

  return (
    <div className="explorer-nav">
      <Link
        to={backTo}
        className="nav-back-pill"
        aria-label={`Back to ${backLabel}`}
      >
        <span aria-hidden="true">←</span>
        <span>Back</span>
      </Link>
      {ancestors.length > 0 && (
        <nav className="explorer-breadcrumbs" aria-label="Breadcrumb">
          {ancestors.map((node, index) => {
            const isFirst = index === 0;
            const isLast = index === ancestors.length - 1;
            const isMiddle = !isFirst && !isLast;
            return (
              <span
                key={node.route}
                className={`explorer-crumb-item${isMiddle ? ' is-middle' : ''}${
                  isLast ? ' is-last' : ''
                }`}
              >
                {index > 0 && <span className="explorer-crumb-sep">/</span>}
                {hasCollapsedMiddle && isLast && (
                  <span className="explorer-crumb-ellipsis" aria-hidden="true">
                    … /
                  </span>
                )}
                <Link to={node.route} className="explorer-crumb-link">
                  {node.name}
                </Link>
              </span>
            );
          })}
        </nav>
      )}
    </div>
  );
}
