import { useId, useState } from 'react';
import { Download, CircleHelp, Search } from 'lucide-react';
import type { AccountsPanelProps } from '../../../../packages/design/accounts';
import { FinancialYearSelect, PeriodPresetChips } from '../../../../src/components/ui';

/** Browser report directory; data, generation and exports stay in AccountsView. */
export function WebAccountsPanel(p: AccountsPanelProps) {
  const id = useId();
  const [search, setSearch] = useState('');
  const selected = [...p.accountTabs, ...p.reportTabs].find(t => t.key === p.tab);
  const matches = (label: string) => label.toLowerCase().includes(search.trim().toLowerCase());
  const hasMatches = [...p.accountTabs, ...p.reportTabs].some(t => matches(t.label));
  return (
    <div className="web-accounts-workspace">
      <header className="business-page-header">
        <div>
          <p className="business-eyebrow">Financial workspace</p>
          <h2>{p.title}</h2>
          <p>{p.subtitle}</p>
        </div>
        <div className="business-actions">
          {p.onHelp && (
            <button type="button" onClick={p.onHelp}>
              <CircleHelp size={16} /> Accounts guide
            </button>
          )}
          {p.onExport && (
            <button type="button" onClick={p.onExport} disabled={!p.canExport}>
              <Download size={16} /> Export data
            </button>
          )}
        </div>
      </header>
      <div className="web-accounts-columns">
        <nav className="business-sheet report-directory" aria-label="Accounts reports">
          <label className="business-field">
            <span>Find a report</span>
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search statements…"
            />
          </label>
          {[
            { title: 'Accounts', tabs: p.accountTabs },
            { title: 'Compliance', tabs: p.reportTabs },
          ].map(group => {
            const tabs = group.tabs.filter(t => matches(t.label));
            return tabs.length ? (
              <section key={group.title}>
                <h3>{group.title}</h3>
                {tabs.map(t => (
                  <button
                    type="button"
                    key={t.key}
                    aria-current={p.tab === t.key ? 'page' : undefined}
                    onClick={() => p.onSelectTab(t.key)}
                  >
                    <t.icon size={17} aria-hidden="true" />
                    <span>{t.label}</span>
                  </button>
                ))}
              </section>
            ) : null;
          })}
          {!hasMatches && (
            <p role="status" className="business-empty">
              No matching reports. Try another name.
            </p>
          )}
        </nav>
        <section className="report-workspace" aria-label={selected?.label || 'Selected report'}>
          <div className="report-workspace-title">
            <p className="business-eyebrow">{p.reportTabs.some(t => t.key === p.tab) ? 'Compliance' : 'Accounts'}</p>
            <h3>{selected?.label || 'Choose a report'}</h3>
          </div>
          {!p.hideToolbar && p.tab !== 'gstr2b' && (
            <section className="business-sheet report-controls" aria-label="Report parameters">
              {p.showDateRange && (
                <>
                  <label className="business-field" htmlFor={`${id}-from`}>
                    <span>From date</span>
                    <input id={`${id}-from`} type="date" value={p.from} onChange={e => p.onFrom(e.target.value)} />
                  </label>
                  <label className="business-field" htmlFor={`${id}-to`}>
                    <span>To date</span>
                    <input id={`${id}-to`} type="date" value={p.to} onChange={e => p.onTo(e.target.value)} />
                  </label>
                  {p.onFyYear && (
                    <FinancialYearSelect
                      value={p.fyStartYear}
                      from={p.from}
                      to={p.to}
                      onChange={p.onFyYear}
                      label={p.fyLabel || 'Financial year'}
                    />
                  )}
                  {p.periodPresets && p.onPeriodPreset && (
                    <div className="report-presets">
                      <span className="business-eyebrow">Period</span>
                      <PeriodPresetChips
                        presets={p.periodPresets}
                        activeId={p.activePeriodPreset}
                        onSelect={p.onPeriodPreset}
                      />
                    </div>
                  )}
                </>
              )}
              {p.tab === 'ledger' && p.onLedgerFilter && (
                <div className="business-field">
                  <label htmlFor={`${id}-type`}>Transaction type</label>
                  <select id={`${id}-type`} value={p.ledgerFilter} onChange={e => p.onLedgerFilter?.(e.target.value)}>
                    <option value="all">Cash book</option>
                    <option value="sales">Sales/Distribution</option>
                    <option value="purchases">Purchases</option>
                    <option value="payments">Payments</option>
                  </select>
                </div>
              )}
              {['gst', 'gstr3b', 'itc'].includes(p.tab) &&
                p.onGstMonth &&
                p.onGstYear &&
                p.gstMonth != null &&
                p.gstYear != null && (
                  <>
                    {p.tab !== 'itc' && (
                      <div className="business-field">
                        <label htmlFor={`${id}-month`}>Month</label>
                        <select
                          id={`${id}-month`}
                          value={p.gstMonth}
                          onChange={e => p.onGstMonth?.(Number(e.target.value))}
                        >
                          {Array.from({ length: 12 }, (_, i) => (
                            <option key={i} value={i + 1}>
                              {new Date(2000, i).toLocaleString('en', { month: 'long' })}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <label className="business-field" htmlFor={`${id}-year`}>
                      <span>{p.tab === 'itc' ? 'FY start year' : 'Year'}</span>
                      <input
                        id={`${id}-year`}
                        type="number"
                        value={p.tab === 'itc' ? (p.gstMonth <= 3 ? p.gstYear - 1 : p.gstYear) : p.gstYear}
                        onChange={e => {
                          const year = parseInt(e.target.value, 10);
                          if (!Number.isFinite(year)) return;
                          p.onGstYear?.(year);
                          if (p.tab === 'itc') p.onGstMonth?.(4);
                        }}
                      />
                    </label>
                  </>
                )}
              <div className="business-actions">
                <button type="button" className="business-primary" onClick={p.onGenerate} disabled={p.loading}>
                  <Search size={16} />
                  {p.loading ? 'Generating…' : 'Generate report'}
                </button>
                {p.gstr1Slot}
              </div>
            </section>
          )}
          <div className="report-output" aria-busy={p.loading}>
            {p.children}
          </div>
          {p.showEmpty && (
            <div className="business-sheet business-empty">
              <h4>Your report starts here</h4>
              <p>Choose a report, review its period and select Generate report.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
