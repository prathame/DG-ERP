import { useState } from 'react';
import { useToast } from '../../components/ui/Toast';
import { openPrintWindow, printBillInWindow, PRINT_POPUP_BLOCKED } from '../../lib/utils';
import { isMobileAppShell, isElectronAppShell } from '../../lib/mobileAppShell';
import { hospApi } from './hospApi';
import { generateKotHtml, sessionCompanyName, type KotTicket } from './hospThermalPrint';
import { useHospitalityFeed } from './useHospitalityFeed';
import { WebTicketsLayout } from '../../../apps/web/features/hospitality/WebTicketsLayout';
import { DesktopTicketsLayout } from '../../../apps/desktop/src/features/hospitality/DesktopTicketsLayout';
import { MobileTicketsLayout } from '../../../apps/mobile/src/features/hospitality/MobileTicketsLayout';
const readTickets = async () => (await hospApi.kitchen()).tickets as KotTicket[];
const stages = [
  { id: 'queued', label: 'Queued', next: 'preparing', action: 'Start preparing' },
  { id: 'preparing', label: 'Preparing', next: 'ready', action: 'Mark ready' },
  { id: 'ready', label: 'Ready', next: 'served', action: 'Mark served' },
];
export function HospitalityKitchenView() {
  const { toast } = useToast();
  const feed = useHospitalityFeed(readTickets, [], 3000);
  const [query, setQuery] = useState('');
  const Layout = isMobileAppShell()
    ? MobileTicketsLayout
    : isElectronAppShell()
      ? DesktopTicketsLayout
      : WebTicketsLayout;
  function printKot(ticket: KotTicket) {
    const w = openPrintWindow('Preparing KOT…');
    if (!w) {
      toast(PRINT_POPUP_BLOCKED, 'error');
      return;
    }
    printBillInWindow(
      w,
      generateKotHtml(ticket, sessionCompanyName()),
      `KOT-${ticket.label || ticket.table_name || 'KOT'}`,
    );
  }
  const tickets = feed.data.filter(t =>
    [t.label, t.table_name, t.name, t.waiter_name].some(value =>
      value?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <Layout
      toolbar={
        <div className="ticket-toolbar">
          <label className="business-field">
            Find a ticket
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Table, item or waiter"
            />
          </label>
          <button type="button" disabled={feed.busy || feed.refreshing} onClick={feed.refresh}>
            Refresh tickets
          </button>
          <p role="status">
            {feed.busy
              ? 'Updating ticket…'
              : feed.refreshing
                ? 'Refreshing tickets…'
                : feed.error
                  ? 'Refresh needed'
                  : 'Live · refreshes every 3 seconds'}
          </p>
        </div>
      }
      notice={
        <>
          {feed.error && <p role="alert">Tickets could not be refreshed. {feed.error} Use Refresh tickets to retry.</p>}
          {feed.notice && <p role="alert">{feed.notice}</p>}
        </>
      }
      lanes={stages.map(stage => {
        const items = tickets.filter(ticket => ticket.kitchen_status === stage.id);
        return {
          id: stage.id,
          label: stage.label,
          count: items.length,
          content: !feed.loaded ? (
            <p>Waiting for tickets…</p>
          ) : items.length === 0 ? (
            <p className="ticket-empty">{query ? 'No matching tickets' : 'No tickets in this stage'}</p>
          ) : (
            items.map(ticket => (
              <article
                className="ticket-card"
                key={ticket.id}
                aria-label={`${ticket.label || ticket.table_name} ${ticket.name}`}
              >
                <header>
                  <strong>{ticket.label || ticket.table_name || 'Order'}</strong>
                  <span>{ticket.order_type === 'parcel' ? 'Parcel' : 'Dine in'}</span>
                </header>
                <h3>
                  {ticket.qty} × {ticket.name}
                </h3>
                {ticket.modifiers?.length > 0 && (
                  <ul>
                    {ticket.modifiers.map((modifier, index) => (
                      <li key={index}>{modifier.name}</li>
                    ))}
                  </ul>
                )}
                {ticket.notes && <p className="ticket-note">Note: {ticket.notes}</p>}
                {ticket.waiter_name && <p>Waiter: {ticket.waiter_name}</p>}
                {ticket.fired_at && !Number.isNaN(Date.parse(ticket.fired_at)) && (
                  <p>
                    Ordered{' '}
                    <time dateTime={ticket.fired_at}>
                      {new Date(ticket.fired_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </time>
                  </p>
                )}
                <footer>
                  <button type="button" onClick={() => printKot(ticket)}>
                    Print ticket
                  </button>
                  <button
                    className="ticket-primary"
                    type="button"
                    disabled={feed.unavailable}
                    onClick={() => void feed.act(() => hospApi.setItemStatus(ticket.id, stage.next))}
                  >
                    {stage.id === 'ready' && ticket.order_type === 'parcel' ? 'Handed over' : stage.action}
                  </button>
                </footer>
              </article>
            ))
          ),
        };
      })}
    />
  );
}
