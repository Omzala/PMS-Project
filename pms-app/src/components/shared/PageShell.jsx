import React from 'react';

const PageShell = ({ title, subtitle, description, actions, children }) => {
  return (
    <div className="min-h-screen w-full neo-shell">
      <div className="max-w-7xl mx-auto flex flex-col gap-5 px-4 py-6 lg:px-8">
        {(title || subtitle || description || actions) && (
          <header className="neo-panel p-5 lg:p-7 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                {subtitle && (
                  <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--text-soft)]">
                    {subtitle}
                  </p>
                )}
                {title && (
                  <h1 className="text-2xl lg:text-3xl font-black text-[var(--text-strong)]">
                    {title}
                  </h1>
                )}
                {description && (
                  <p className="text-sm text-[var(--text-muted)] max-w-2xl">
                    {description}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex flex-wrap items-center gap-3">{actions}</div>
              )}
            </div>
          </header>
        )}
        {children}
      </div>
    </div>
  );
};

export default PageShell;
