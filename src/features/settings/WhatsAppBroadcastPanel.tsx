/**
 * WhatsApp Broadcast — send message + optional image to all/selected customers or vendors.
 * Requires WhatsApp Web session (Baileys) to be connected.
 */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { fetchApi } from '../../api';
import { ReportLedger } from '../../../packages/design/reports';

interface BroadcastRecipient {
  id: string;
  name: string;
  phone: string;
  status: string;
  error_message: string | null;
  sent_at: string | null;
}

type RecipientType = 'all_customers' | 'selected_customers' | 'all_vendors' | 'selected_vendors';

interface Recipient {
  id: string;
  name: string;
  phone: string;
}
interface BroadcastStatus {
  id: string;
  message: string;
  recipientType: string;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  status: 'running' | 'completed' | 'failed';
  createdAt: string;
  completedAt: string | null;
}
interface WaStatus {
  status: 'connected' | 'qr_pending' | 'connecting' | 'disconnected';
  phoneNumber: string | null;
}

const PLACEHOLDERS = ['{customerName}', '{name}', '{phone}', '{businessName}'];

export function WhatsAppBroadcastPanel() {
  const [waStatus, setWaStatus] = useState<WaStatus | null>(null);
  const [message, setMessage] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uncertainSend, setUncertainSend] = useState(false);
  const [reviewedHistory, setReviewedHistory] = useState(false);
  const [recipientType, setRecipientType] = useState<RecipientType>('all_customers');
  const [sending, setSending] = useState(false);
  const pending = useRef(false);
  const [listError, setListError] = useState(false);
  const [listVersion, setListVersion] = useState(0);
  const [activeBroadcast, setActiveBroadcast] = useState<BroadcastStatus | null>(null);
  const [recentBroadcasts, setRecentBroadcasts] = useState<BroadcastStatus[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expandedBroadcast, setExpandedBroadcast] = useState<string | null>(null);
  const [broadcastRecipients, setBroadcastRecipients] = useState<Record<string, BroadcastRecipient[]>>({});

  // Recipient selection
  const [allCustomers, setAllCustomers] = useState<Recipient[]>([]);
  const [allVendors, setAllVendors] = useState<Recipient[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [loadingList, setLoadingList] = useState(false);

  const [historyVersion, setHistoryVersion] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [connectionError, setConnectionError] = useState(false);
  const [pollIds, setPollIds] = useState<string[]>([]);
  const [pollVersion, setPollVersion] = useState(0);
  const [pollError, setPollError] = useState(false);
  const [recipientError, setRecipientError] = useState<string | null>(null);
  const [recipientVersion, setRecipientVersion] = useState(0);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setConnectionError(false);
    setWaStatus(null);
    setHistoryLoading(true);
    setHistoryError(false);
    fetchApi<WaStatus>('/whatsapp-web/status')
      .then(r => {
        if (active) setWaStatus(r);
      })
      .catch(() => {
        if (active) setConnectionError(true);
      });
    fetchApi<BroadcastStatus[]>('/whatsapp/broadcast')
      .then(rows => {
        if (active) {
          setRecentBroadcasts(rows);
          const running = rows.filter(r => r.status === 'running');
          setPollIds(running.map(r => r.id));
          setActiveBroadcast(running[0] ?? null);
        }
      })
      .catch(() => {
        if (active) setHistoryError(true);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [historyVersion]);

  // Load list when switching to "selected" mode
  const isCustomerMode = recipientType === 'all_customers' || recipientType === 'selected_customers';
  const isSelectedMode = recipientType === 'selected_customers' || recipientType === 'selected_vendors';
  const list = isCustomerMode ? allCustomers : allVendors;

  useEffect(() => {
    if (!isSelectedMode) return;
    let active = true;
    setLoadingList(true);
    setListError(false);
    const endpoint = isCustomerMode ? '/customers?limit=500' : '/vendors?limit=500';
    fetchApi<{ data?: Recipient[]; rows?: Recipient[] } | Recipient[]>(endpoint)
      .then(res => {
        if (!active) return;
        const rows = Array.isArray(res)
          ? res
          : ((res as { data?: Recipient[]; rows?: Recipient[] }).data ?? (res as { rows?: Recipient[] }).rows ?? []);
        const withPhone = rows.filter(r => r.phone);
        if (isCustomerMode) setAllCustomers(withPhone);
        else setAllVendors(withPhone);
      })
      .catch(() => {
        if (active) setListError(true);
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [recipientType, isCustomerMode, isSelectedMode, listVersion]);

  const filteredList = list.filter(
    r => r.name.toLowerCase().includes(search.toLowerCase()) || r.phone.includes(search),
  );

  const toggleId = (id: string) =>
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleTypeClick = (type: RecipientType) => {
    setRecipientType(type);
    setSelectedIds(new Set());
    setSearch('');
  };

  useEffect(() => {
    if (!pollIds.length) {
      setPollError(false);
      return;
    }
    let active = true;
    let remaining = [...pollIds];
    let timer: ReturnType<typeof setTimeout> | undefined;
    setPollError(false);
    const poll = async () => {
      const next: string[] = [];
      let failed = false;
      for (const id of remaining) {
        if (!active) return;
        try {
          const row = await fetchApi<BroadcastStatus>(`/whatsapp/broadcast/${id}`);
          if (!active) return;
          setActiveBroadcast(previous => (previous?.id === row.id ? row : previous));
          setRecentBroadcasts(prev => {
            const found = prev.some(r => r.id === row.id);
            return found ? prev.map(r => (r.id === row.id ? row : r)) : [row, ...prev];
          });
          if (row.status === 'running') next.push(id);
        } catch {
          failed = true;
          next.push(id);
        }
      }
      if (!active) return;
      remaining = next;
      setPollError(failed);
      if (failed) return;
      if (remaining.length) timer = setTimeout(poll, 2000);
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pollIds, pollVersion]);

  useEffect(() => {
    if (!expandedBroadcast) return;
    let active = true;
    setRecipientError(null);
    setBroadcastRecipients(prev => {
      const next = { ...prev };
      delete next[expandedBroadcast];
      return next;
    });
    fetchApi<BroadcastRecipient[]>(`/whatsapp/broadcast/${expandedBroadcast}/recipients`)
      .then(rows => {
        if (active) setBroadcastRecipients(prev => ({ ...prev, [expandedBroadcast]: rows }));
      })
      .catch(() => {
        if (active) setRecipientError(expandedBroadcast);
      });
    return () => {
      active = false;
    };
  }, [expandedBroadcast, recipientVersion]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024 ||
      file.size === 0
    ) {
      setError('Choose a non-empty JPEG, PNG or WebP image up to 5 MB.');
      e.target.value = '';
      setImageFile(null);
      return;
    }
    setError(null);
    setImageFile(file);
  };

  const insertPlaceholder = (p: string) => {
    const ta = document.getElementById('broadcast-msg') as HTMLTextAreaElement | null;
    if (!ta) {
      setMessage(m => m + p);
      return;
    }
    const s = ta.selectionStart,
      e = ta.selectionEnd;
    if (message.length - (e - s) + p.length > 4096) return;
    setMessage(m => m.slice(0, s) + p + m.slice(e));
    setTimeout(() => {
      ta.focus();
      ta.setSelectionRange(s + p.length, s + p.length);
    }, 0);
  };

  const handleSend = async () => {
    if (
      uncertainSend ||
      pending.current ||
      waStatus?.status !== 'connected' ||
      (isSelectedMode && (loadingList || listError))
    )
      return;
    if (!message.trim()) {
      setError('Please enter a message');
      return;
    }
    if (isSelectedMode && selectedIds.size === 0) {
      setError('Select at least one recipient');
      return;
    }
    pending.current = true;
    setError(null);
    setSending(true);
    let submitted = false;
    try {
      let imageBase64: string | undefined;
      let imageMimetype: string | undefined;
      if (imageFile) {
        imageBase64 = await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res((r.result as string).split(',')[1]);
          r.onerror = () => rej(new Error('Image could not be read. Choose the image again.'));
          r.onabort = () => rej(new Error('Image reading was interrupted. Choose the image again.'));
          r.readAsDataURL(imageFile);
        });
        imageMimetype = imageFile.type;
      }
      const recipientIds = isSelectedMode ? [...selectedIds] : [];
      submitted = true;
      const result = await fetchApi<{ ok: boolean; broadcastId: string; totalRecipients: number }>(
        '/whatsapp/broadcast',
        { method: 'POST', body: JSON.stringify({ message, imageBase64, imageMimetype, recipientType, recipientIds }) },
      );
      setActiveBroadcast({
        id: result.broadcastId,
        message,
        recipientType,
        totalRecipients: result.totalRecipients,
        sentCount: 0,
        failedCount: 0,
        status: 'running',
        createdAt: new Date().toISOString(),
        completedAt: null,
      });
      setPollIds(ids => [...new Set([...ids, result.broadcastId])]);
      setMessage('');
      setImageFile(null);
      setImagePreview(null);
      setSelectedIds(new Set());
      if (imageInputRef.current) imageInputRef.current.value = '';
    } catch (err) {
      if (submitted) {
        setUncertainSend(true);
        setReviewedHistory(false);
        setError(null);
      } else setError(err instanceof Error ? err.message : 'Image could not be read. Choose it again.');
    } finally {
      pending.current = false;
      setSending(false);
    }
  };

  const isConnected = waStatus?.status === 'connected';

  return (
    <div className="broadcast-workspace space-y-4">
      <header>
        <h3>Broadcast campaigns</h3>
        <p>Choose your audience and compose a message with an optional image.</p>
      </header>
      {(connectionError || historyError) && (
        <div className="communications-notice">
          <p role="alert">
            {connectionError ? 'Connection status unavailable.' : 'Campaign history could not be loaded.'}
          </p>
          <button type="button" disabled={sending} onClick={() => setHistoryVersion(v => v + 1)}>
            Retry campaign overview
          </button>
        </div>
      )}
      {!isConnected && !connectionError && (
        <div className="rounded-lg bg-yellow-50 border border-yellow-200 px-4 py-3 text-sm text-yellow-800">
          {waStatus
            ? 'WhatsApp is not connected. Use the Connection section to link your account.'
            : 'Checking WhatsApp connection…'}
        </div>
      )}

      {uncertainSend && (
        <section className="communications-notice" aria-label="Unconfirmed campaign">
          <p role="alert">
            The campaign submission could not be confirmed. It may already be sending. Review campaign history before
            starting another campaign.
          </p>
          <button
            type="button"
            disabled={historyLoading}
            onClick={() => {
              setReviewedHistory(false);
              setHistoryVersion(v => v + 1);
            }}
          >
            Refresh campaign history
          </button>
          <label className="communications-check">
            <input
              type="checkbox"
              disabled={historyLoading || historyError}
              checked={reviewedHistory}
              onChange={e => setReviewedHistory(e.target.checked)}
            />
            I reviewed the campaign history and understand another send could duplicate messages.
          </label>
          <button
            type="button"
            disabled={!reviewedHistory || historyLoading || historyError}
            onClick={() => setUncertainSend(false)}
          >
            Enable a new send
          </button>
        </section>
      )}
      <fieldset
        disabled={!isConnected || sending || uncertainSend}
        className="business-sheet communications-section space-y-4"
      >
        <legend className="sr-only">Compose broadcast</legend>
        {/* Recipient type — 4 options */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Send to</label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['all_customers', 'All Customers'],
                ['all_vendors', 'All Vendors'],
                ['selected_customers', 'Select Customers'],
                ['selected_vendors', 'Select Vendors'],
              ] as [RecipientType, string][]
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={recipientType === v}
                onClick={() => handleTypeClick(v)}
                className={`py-2 rounded-lg text-sm font-medium border transition-colors ${recipientType === v ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-700 border-gray-300 hover:border-orange-300'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Selection dropdown when specific mode */}
        {isSelectedMode && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">
                {selectedIds.size > 0
                  ? `${selectedIds.size} selected`
                  : `Select ${isCustomerMode ? 'customers' : 'vendors'}`}
              </span>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-xs text-gray-400 hover:text-gray-600"
                >
                  Clear all
                </button>
              )}
            </div>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search recipients"
              placeholder={`Search ${isCustomerMode ? 'customers' : 'vendors'}…`}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
            <div className="border border-gray-200 rounded-lg max-h-48 overflow-y-auto">
              {loadingList ? (
                <p className="text-xs text-gray-400 p-3">Loading…</p>
              ) : listError ? (
                <div role="alert" className="communications-notice">
                  Recipients could not be loaded.{' '}
                  <button type="button" onClick={() => setListVersion(v => v + 1)}>
                    Retry recipients
                  </button>
                </div>
              ) : filteredList.length === 0 ? (
                <p className="text-xs text-gray-400 p-3">
                  No {isCustomerMode ? 'customers' : 'vendors'} with phone numbers found
                </p>
              ) : (
                <>
                  {/* Select all shortcut */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds(prev => {
                        const next = new Set(prev);
                        const allSelected = filteredList.every(r => prev.has(r.id));
                        filteredList.forEach(r => {
                          if (allSelected) next.delete(r.id);
                          else next.add(r.id);
                        });
                        return next;
                      });
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-orange-600 hover:bg-orange-50 border-b border-gray-100 font-medium"
                  >
                    {filteredList.every(r => selectedIds.has(r.id))
                      ? 'Deselect visible'
                      : `Select visible (${filteredList.length})`}
                  </button>
                  {filteredList.map(r => (
                    <label key={r.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(r.id)}
                        onChange={() => toggleId(r.id)}
                        className="accent-orange-500"
                      />
                      <div className="min-w-0">
                        <p className="text-sm text-gray-800 truncate">{r.name}</p>
                        <p className="text-xs text-gray-400">{r.phone}</p>
                      </div>
                    </label>
                  ))}
                </>
              )}
            </div>
          </div>
        )}

        {/* Message */}
        <div>
          <label htmlFor="broadcast-msg" className="block text-sm font-medium text-gray-700 mb-1">
            Message
          </label>
          <textarea
            id="broadcast-msg"
            rows={4}
            value={message}
            onChange={e => setMessage(e.target.value)}
            maxLength={4096}
            placeholder="Type your message here…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none"
          />
          <div className="flex items-center justify-between mt-1">
            <div className="flex flex-wrap gap-1">
              {PLACEHOLDERS.map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => insertPlaceholder(p)}
                  className="text-xs px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100"
                >
                  {p}
                </button>
              ))}
            </div>
            <span className="text-xs text-gray-400">{message.length}/4096</span>
          </div>
        </div>

        {/* Image upload */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Image (optional) <span className="text-gray-400 font-normal">— max 5MB</span>
          </label>
          {imagePreview ? (
            <div className="relative inline-block">
              <img
                src={imagePreview}
                alt="preview"
                className="h-32 w-auto rounded-lg border border-gray-200 object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setImageFile(null);
                  setImagePreview(null);
                  if (imageInputRef.current) imageInputRef.current.value = '';
                }}
                aria-label="Remove attachment"
                className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center"
              >
                ×
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg text-sm text-gray-500 hover:border-orange-300 hover:text-orange-600"
            >
              📷 Add image
            </button>
          )}
          <input
            aria-label="Campaign image"
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageChange}
            className="hidden"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleSend}
          disabled={
            uncertainSend ||
            sending ||
            !isConnected ||
            !message.trim() ||
            (isSelectedMode && (loadingList || listError || selectedIds.size === 0))
          }
          className="w-full py-2.5 rounded-lg bg-[#25D366] text-white font-semibold text-sm hover:bg-[#1ebe5d] disabled:opacity-50"
        >
          {sending
            ? 'Starting…'
            : isSelectedMode && selectedIds.size > 0
              ? `Send to ${selectedIds.size} ${isCustomerMode ? 'customers' : 'vendors'}`
              : 'Send Broadcast'}
        </button>
      </fieldset>

      {/* Active broadcast progress */}
      {activeBroadcast && activeBroadcast.status === 'running' && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-blue-900">Sending: {activeBroadcast.message}</p>
            <p className="text-sm text-blue-700">
              {activeBroadcast.sentCount + activeBroadcast.failedCount} / {activeBroadcast.totalRecipients}
            </p>
          </div>
          <div className="w-full bg-blue-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all"
              style={{
                width: `${activeBroadcast.totalRecipients > 0 ? ((activeBroadcast.sentCount + activeBroadcast.failedCount) / activeBroadcast.totalRecipients) * 100 : 0}%`,
              }}
            />
          </div>
          {activeBroadcast.failedCount > 0 && (
            <p className="text-xs text-red-600">{activeBroadcast.failedCount} failed</p>
          )}
          <p className="text-xs text-blue-600">Sending 1 per 2.5s to avoid WhatsApp limits</p>
        </div>
      )}

      {activeBroadcast && activeBroadcast.status !== 'running' && (
        <div
          className={`rounded-xl border p-4 ${activeBroadcast.status === 'completed' ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}
        >
          <p className="text-sm font-medium">
            {activeBroadcast.status === 'completed' ? '✅ Broadcast complete' : '❌ Broadcast failed'}
          </p>
          <p className="text-xs text-gray-600 mt-1">
            {activeBroadcast.sentCount} sent · {activeBroadcast.failedCount} failed · {activeBroadcast.totalRecipients}{' '}
            total
          </p>
        </div>
      )}

      {pollError && (
        <div className="communications-notice">
          <p role="alert">Campaign updates paused. Campaigns may still be sending. Retry to refresh their status.</p>
          <button type="button" onClick={() => setPollVersion(v => v + 1)}>
            Retry campaign status
          </button>
        </div>
      )}
      {historyLoading ? (
        <p role="status">Loading campaign history…</p>
      ) : (
        !historyError && (
          <ReportLedger
            title="Recent campaigns"
            empty="No campaigns yet."
            columns={[
              { key: 'message', label: 'Message' },
              { key: 'status', label: 'Status' },
              { key: 'sent', label: 'Sent / total' },
              { key: 'failed', label: 'Failed' },
              { key: 'actions', label: 'Details' },
            ]}
            rows={recentBroadcasts.map(b => ({
              id: b.id,
              cells: {
                message: b.message,
                status: b.status,
                sent: `${b.sentCount} / ${b.totalRecipients}`,
                failed: b.failedCount,
                actions: (
                  <button
                    type="button"
                    aria-expanded={expandedBroadcast === b.id}
                    onClick={() => setExpandedBroadcast(expandedBroadcast === b.id ? null : b.id)}
                  >
                    {expandedBroadcast === b.id ? 'Hide recipients' : 'View recipients'}
                  </button>
                ),
              },
            }))}
          />
        )
      )}
      {expandedBroadcast &&
        (recipientError === expandedBroadcast ? (
          <div className="communications-notice">
            <p role="alert">Delivery details could not be loaded.</p>
            <button type="button" onClick={() => setRecipientVersion(v => v + 1)}>
              Retry delivery details
            </button>
          </div>
        ) : !broadcastRecipients[expandedBroadcast] ? (
          <p role="status">Loading delivery details…</p>
        ) : (
          <ReportLedger
            title="Campaign recipients"
            empty="No recipient data recorded."
            columns={[
              { key: 'name', label: 'Name' },
              { key: 'phone', label: 'Phone' },
              { key: 'status', label: 'Status' },
              { key: 'sent', label: 'Sent at' },
              { key: 'error', label: 'Details' },
            ]}
            rows={broadcastRecipients[expandedBroadcast].map(r => ({
              id: r.id,
              cells: {
                name: r.name,
                phone: r.phone,
                status: r.status,
                sent: r.sent_at ? new Date(r.sent_at).toLocaleString() : '—',
                error: r.error_message || '—',
              },
            }))}
          />
        ))}
    </div>
  );
}
