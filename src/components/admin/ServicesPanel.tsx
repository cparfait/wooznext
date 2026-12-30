'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

interface Service {
  id: string;
  name: string;
  prefix: string;
  isActive: boolean;
  feedUrl: string | null;
  feedActive: boolean;
  tickerMessage: string | null;
  tickerActive: boolean;
  tickerPosition: string;
  tickerHeight: number;
  tickerBgColor: string;
  tickerTextColor: string;
  tickerFontSize: number;
  showPreviousTickets: boolean;
  _count: { agents: number; counters: number };
  activeCounters: number;
  connectedAgents: number;
}

interface DayHours {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  openTimePm: string | null;
  closeTimePm: string | null;
  isClosed: boolean;
  isClosedAm: boolean;
  isClosedPm: boolean;
}

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function defaultHours(): DayHours[] {
  return Array.from({ length: 7 }, (_, i) => ({
    dayOfWeek: i,
    openTime: '08:30',
    closeTime: '12:00',
    openTimePm: '13:30',
    closeTimePm: '17:00',
    isClosed: i >= 5,
    isClosedAm: i >= 5,
    isClosedPm: i >= 5,
  }));
}

function TimeSlot({
  label,
  isClosed,
  start,
  end,
  onStartChange,
  onEndChange,
  onToggleClosed,
}: {
  label: string;
  isClosed: boolean;
  start: string;
  end: string;
  onStartChange: (v: string) => void;
  onEndChange: (v: string) => void;
  onToggleClosed: () => void;
}) {
  if (isClosed) {
    return (
      <button
        type="button"
        onClick={onToggleClosed}
        className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-3 py-1 text-xs font-medium text-gray-400 hover:border-primary-400 hover:text-primary-600"
      >
        <span aria-hidden>+</span> {label}
      </button>
    );
  }
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 py-1 pl-3 pr-1 ring-1 ring-primary-100">
      <span className="text-xs font-semibold uppercase tracking-wide text-primary-700">{label}</span>
      <input
        type="time"
        value={start}
        onChange={(e) => onStartChange(e.target.value)}
        className="h-6 border-none bg-transparent px-0 text-xs font-medium text-primary-800 focus:outline-none focus:ring-0"
      />
      <span className="text-primary-400" aria-hidden>&rarr;</span>
      <input
        type="time"
        value={end}
        onChange={(e) => onEndChange(e.target.value)}
        className="h-6 border-none bg-transparent px-0 text-xs font-medium text-primary-800 focus:outline-none focus:ring-0"
      />
      <button
        type="button"
        onClick={onToggleClosed}
        title={`Fermer ${label.toLowerCase()}`}
        className="ml-0.5 rounded-full p-1 text-primary-400 hover:bg-red-100 hover:text-red-500"
      >
        <svg className="h-3 w-3" viewBox="0 0 12 12" fill="none">
          <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

function CopyMenu({
  onCopyToAll,
  onCopyToWeekdays,
}: {
  onCopyToAll: () => void;
  onCopyToWeekdays: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Copier les horaires"
        className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none">
          <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-10 mt-1 w-52 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          <button
            type="button"
            onClick={() => {
              onCopyToAll();
              setOpen(false);
            }}
            className="block w-full px-3 py-1.5 text-left text-xs hover:bg-gray-50"
          >
            Copier a tous les jours
          </button>
          <button
            type="button"
            onClick={() => {
              onCopyToWeekdays();
              setOpen(false);
            }}
            className="block w-full px-3 py-1.5 text-left text-xs hover:bg-gray-50"
          >
            Copier a Lun-Ven
          </button>
        </div>
      )}
    </div>
  );
}

function OpeningHoursEditor({ serviceId }: { serviceId: string }) {
  const [hours, setHours] = useState<DayHours[]>(defaultHours());
  const [saving, setSaving] = useState(false);
  const [loadingHours, setLoadingHours] = useState(true);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    async function loadHours() {
      setLoadingHours(true);
      try {
        const res = await fetch(`/api/admin/services/${serviceId}/hours`);
        if (res.ok) {
          const data = await res.json();
          if (data.hours && data.hours.length === 7) {
            setHours(data.hours);
          }
        }
      } catch {
        // Use defaults on error
      }
      setLoadingHours(false);
    }
    loadHours();
  }, [serviceId]);

  function updateDay(dayOfWeek: number, field: keyof DayHours, value: string | boolean) {
    setHours((prev) =>
      prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, [field]: value } : d))
    );
  }

  function toggleDay(dayOfWeek: number) {
    setHours((prev) =>
      prev.map((d) => {
        if (d.dayOfWeek !== dayOfWeek) return d;
        const newClosed = !d.isClosed;
        return { ...d, isClosed: newClosed, isClosedAm: newClosed, isClosedPm: newClosed };
      })
    );
  }

  function copyDayTo(sourceDay: number, predicate: (dayOfWeek: number) => boolean) {
    const source = hours.find((d) => d.dayOfWeek === sourceDay);
    if (!source) return;
    setHours((prev) =>
      prev.map((d) =>
        predicate(d.dayOfWeek)
          ? {
              ...d,
              openTime: source.openTime,
              closeTime: source.closeTime,
              openTimePm: source.openTimePm,
              closeTimePm: source.closeTimePm,
              isClosed: source.isClosed,
              isClosedAm: source.isClosedAm,
              isClosedPm: source.isClosedPm,
            }
          : d
      )
    );
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/services/${serviceId}/hours`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hours }),
      });
      if (res.ok) {
        setMessage({ type: 'success', text: 'Horaires enregistres.' });
      } else {
        const data = await res.json();
        setMessage({ type: 'error', text: data.error || 'Erreur lors de la sauvegarde.' });
      }
    } catch {
      setMessage({ type: 'error', text: 'Erreur reseau.' });
    }
    setSaving(false);
    setTimeout(() => setMessage(null), 3000);
  }

  if (loadingHours) {
    return <p className="py-3 text-center text-xs text-gray-400">Chargement des horaires...</p>;
  }

  const openCount = hours.filter((d) => !d.isClosed).length;

  return (
    <div className="mt-3 border-t border-gray-100 pt-3">
      <div className="mb-2 flex items-center justify-between px-2">
        <span className="text-xs text-gray-500">
          {openCount}/7 jour{openCount > 1 ? 's' : ''} ouvert{openCount > 1 ? 's' : ''}
        </span>
      </div>

      <div className="space-y-0.5">
        {hours.map((day) => (
          <div
            key={day.dayOfWeek}
            className={`group flex min-h-[3rem] items-center gap-3 rounded-lg px-2 py-2 transition-colors ${
              day.isClosed ? 'bg-gray-50/60' : 'hover:bg-gray-50'
            }`}
          >
            <button
              type="button"
              role="switch"
              aria-checked={!day.isClosed}
              aria-label={`${DAY_NAMES[day.dayOfWeek]} ${day.isClosed ? 'ferme' : 'ouvert'}`}
              onClick={() => toggleDay(day.dayOfWeek)}
              className={`relative h-5 w-9 flex-shrink-0 rounded-full transition-colors ${
                day.isClosed ? 'bg-gray-200' : 'bg-primary-500'
              }`}
            >
              <span
                className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                  day.isClosed ? 'translate-x-0' : 'translate-x-4'
                }`}
              />
            </button>

            <span
              className={`ml-2 w-24 flex-shrink-0 text-sm font-medium ${
                day.isClosed ? 'text-gray-400' : 'text-gray-800'
              }`}
            >
              {DAY_NAMES[day.dayOfWeek]}
            </span>

            <div className="min-w-0 flex-1">
              {day.isClosed ? (
                <span className="text-xs italic text-gray-400">Ferme toute la journee</span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <TimeSlot
                    label="Matin"
                    isClosed={day.isClosedAm}
                    start={day.openTime}
                    end={day.closeTime}
                    onStartChange={(v) => updateDay(day.dayOfWeek, 'openTime', v)}
                    onEndChange={(v) => updateDay(day.dayOfWeek, 'closeTime', v)}
                    onToggleClosed={() => updateDay(day.dayOfWeek, 'isClosedAm', !day.isClosedAm)}
                  />
                  <TimeSlot
                    label="Ap.-m."
                    isClosed={day.isClosedPm}
                    start={day.openTimePm || '13:30'}
                    end={day.closeTimePm || '17:00'}
                    onStartChange={(v) => updateDay(day.dayOfWeek, 'openTimePm', v)}
                    onEndChange={(v) => updateDay(day.dayOfWeek, 'closeTimePm', v)}
                    onToggleClosed={() => updateDay(day.dayOfWeek, 'isClosedPm', !day.isClosedPm)}
                  />
                </div>
              )}
            </div>

            <CopyMenu
              onCopyToAll={() => copyDayTo(day.dayOfWeek, (d) => d !== day.dayOfWeek)}
              onCopyToWeekdays={() =>
                copyDayTo(day.dayOfWeek, (d) => d !== day.dayOfWeek && d < 5)
              }
            />
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3 border-t border-gray-100 pt-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-primary-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-primary-600 disabled:opacity-50"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer les horaires'}
        </button>
        {message && (
          <span
            className={`text-xs font-medium ${
              message.type === 'success' ? 'text-green-600' : 'text-red-600'
            }`}
          >
            {message.text}
          </span>
        )}
      </div>
    </div>
  );
}

function ServiceLinks({ serviceId }: { serviceId: string }) {
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const visitorUrl = `${baseUrl}/?service=${serviceId}`;
  const displayUrl = `${baseUrl}/display/${serviceId}`;
  const qrCodeUrl = `${baseUrl}/api/qrcode?serviceId=${serviceId}`;
  const logoUrl = '/api/logo';

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
  }

  function handlePrintQR() {
    const win = window.open('', '_blank', 'width=600,height=800');
    if (!win) return;
    win.document.write(`<!DOCTYPE html>
<html><head><title>QR Code</title>
<style>
  body { font-family: 'Montserrat', Arial, sans-serif; text-align: center; padding: 40px; }
  .logo { max-height: 80px; margin-bottom: 20px; }
  .qr { width: 300px; height: 300px; margin: 20px auto; }
  h2 { color: #006e46; margin-bottom: 10px; }
  p { color: #333; font-size: 16px; line-height: 1.5; max-width: 400px; margin: 10px auto; }
  @media print { body { padding: 60px 40px; } }
</style></head><body>
<img src="${logoUrl}" class="logo" onerror="this.style.display='none'" />
<h2>File d'attente numerique</h2>
<img src="${qrCodeUrl}" class="qr" />
<p>Scannez ce QR code avec votre telephone pour obtenir un ticket virtuel et suivre votre position dans la file.</p>
<script>window.onload=function(){setTimeout(function(){window.print()},500)}</script>
</body></html>`);
    win.document.close();
  }

  return (
    <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
      <div className="flex items-start gap-4">
        <div className="flex-shrink-0 rounded-lg border border-gray-200 bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrCodeUrl} alt="QR Code" className="h-28 w-28" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-xs font-medium text-gray-500">Page visiteur (QR code)</p>
            <div className="flex items-center gap-1">
              <code className="block truncate text-xs text-primary-600">{visitorUrl}</code>
              <button
                onClick={() => copyToClipboard(visitorUrl)}
                className="flex-shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                title="Copier"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
                </svg>
              </button>
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500">Ecran d&apos;affichage</p>
            <div className="flex items-center gap-1">
              <code className="block truncate text-xs text-primary-600">{displayUrl}</code>
              <button
                onClick={() => copyToClipboard(displayUrl)}
                className="flex-shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                title="Copier"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
                </svg>
              </button>
            </div>
          </div>
          <button
            onClick={handlePrintQR}
            className="mt-1 rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-600"
          >
            Imprimer le QR code
          </button>
        </div>
      </div>
    </div>
  );
}

interface Counter {
  id: string;
  label: string;
  isActive: boolean;
  agent: { id: string; firstName: string; lastName: string } | null;
  currentTicket: { id: string; displayCode: string } | null;
}

function CountersEditor({ serviceId }: { serviceId: string }) {
  const [counters, setCounters] = useState<Counter[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [releasingId, setReleasingId] = useState<string | null>(null);

  const fetchCounters = useCallback(async () => {
    const res = await fetch(`/api/admin/counters?serviceId=${serviceId}`);
    if (res.ok) {
      const data = await res.json();
      setCounters(data.counters);
    }
  }, [serviceId]);

  useEffect(() => {
    fetchCounters();
  }, [fetchCounters]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const label = newLabel.trim() || `Guichet ${counters.length + 1}`;
    const res = await fetch('/api/admin/counters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, serviceId }),
    });
    if (res.ok) {
      setNewLabel('');
      await fetchCounters();
    }
    setLoading(false);
  }

  async function handleRename(id: string) {
    if (!editingLabel.trim()) return;
    const res = await fetch(`/api/admin/counters/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: editingLabel.trim() }),
    });
    if (res.ok) {
      setEditingId(null);
      setEditingLabel('');
      await fetchCounters();
    }
  }

  async function handleRelease(id: string) {
    setReleasingId(id);
    try {
      await fetch(`/api/admin/counters/${id}/release`, { method: 'POST' });
      await fetchCounters();
    } catch {
      // silent
    }
    setReleasingId(null);
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/admin/counters/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteConfirmId(null);
      await fetchCounters();
    } else {
      const data = await res.json();
      alert(data.error || 'Impossible de supprimer ce guichet.');
      setDeleteConfirmId(null);
    }
  }

  return (
    <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
      <form onSubmit={handleCreate} className="flex gap-2">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder={`Guichet ${counters.length + 1}`}
          className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs focus:border-primary-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-primary-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-600 disabled:opacity-50"
        >
          Ajouter
        </button>
      </form>

      {counters.length === 0 && (
        <p className="text-xs text-gray-400">Aucun guichet pour ce service.</p>
      )}

      <div className="space-y-1.5">
        {counters.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
            <div className="min-w-0 flex-1">
              {editingId === c.id ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingLabel}
                    onChange={(e) => setEditingLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRename(c.id);
                      if (e.key === 'Escape') { setEditingId(null); setEditingLabel(''); }
                    }}
                    autoFocus
                    className="rounded border border-primary-300 px-2 py-1 text-xs focus:border-primary-500 focus:outline-none"
                  />
                  <button onClick={() => handleRename(c.id)} className="text-xs font-medium text-primary-600 hover:underline">OK</button>
                  <button onClick={() => { setEditingId(null); setEditingLabel(''); }} className="text-xs text-gray-400 hover:underline">Annuler</button>
                </div>
              ) : (
                <div>
                  <span
                    className="cursor-pointer text-sm font-medium text-gray-900 hover:text-primary-600"
                    onClick={() => { setEditingId(c.id); setEditingLabel(c.label); }}
                    title="Cliquer pour renommer"
                  >
                    {c.label}
                  </span>
                  <span className="ml-2 text-xs text-gray-400">
                    {c.agent ? `${c.agent.firstName} ${c.agent.lastName}` : 'Libre'}
                    {c.currentTicket && ` - ${c.currentTicket.displayCode}`}
                  </span>
                </div>
              )}
            </div>
            {editingId !== c.id && (
              <div className="ml-2 flex items-center gap-1">
                {c.agent && (
                  <button
                    onClick={() => handleRelease(c.id)}
                    disabled={releasingId === c.id}
                    className="rounded bg-orange-100 px-2 py-1 text-xs font-medium text-orange-600 hover:bg-orange-200 disabled:opacity-50"
                  >
                    {releasingId === c.id ? '...' : 'Liberer'}
                  </button>
                )}
                {deleteConfirmId === c.id ? (
                  <>
                    <button onClick={() => handleDelete(c.id)} className="rounded bg-red-500 px-2 py-1 text-xs font-medium text-white hover:bg-red-600">Confirmer</button>
                    <button onClick={() => setDeleteConfirmId(null)} className="rounded px-2 py-1 text-xs text-gray-400 hover:bg-gray-200">Annuler</button>
                  </>
                ) : (
                  <button onClick={() => setDeleteConfirmId(c.id)} className="rounded px-2 py-1 text-xs text-red-500 hover:bg-red-50">Supprimer</button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DisplaySettings({
  serviceId,
  initialFeedUrl,
  initialFeedActive,
  initialTickerMessage,
  initialTickerActive,
  initialTickerPosition,
  initialTickerHeight,
  initialTickerBgColor,
  initialTickerTextColor,
  initialTickerFontSize,
  initialShowPreviousTickets,
  onUpdate,
  service,
}: {
  serviceId: string;
  initialFeedUrl: string | null;
  initialFeedActive: boolean;
  initialTickerMessage: string | null;
  initialTickerActive: boolean;
  initialTickerPosition: string;
  initialTickerHeight: number;
  initialTickerBgColor: string;
  initialTickerTextColor: string;
  initialTickerFontSize: number;
  initialShowPreviousTickets: boolean;
  onUpdate: () => void;
  service: Service;
}) {
  const [feedUrl, setFeedUrl] = useState(initialFeedUrl || '');
  const [feedActive, setFeedActive] = useState(initialFeedActive);
  const [feedDirty, setFeedDirty] = useState(false);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedMsg, setFeedMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [ticker, setTicker] = useState(initialTickerMessage || '');
  const [tickerActive, setTickerActive] = useState(initialTickerActive);
  const [tickerPosition, setTickerPosition] = useState(initialTickerPosition || 'bottom');
  const [tickerHeight, setTickerHeight] = useState(initialTickerHeight || 60);
  const [tickerBgColor, setTickerBgColor] = useState(initialTickerBgColor || '#dc2626');
  const [tickerTextColor, setTickerTextColor] = useState(initialTickerTextColor || '#ffffff');
  const [tickerFontSize, setTickerFontSize] = useState(initialTickerFontSize || 24);
  const [tickerDirty, setTickerDirty] = useState(false);
  const [tickerLoading, setTickerLoading] = useState(false);
  const [tickerMsg, setTickerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showTickerSettings, setShowTickerSettings] = useState(false);
  const [showPrevTickets, setShowPrevTickets] = useState(initialShowPreviousTickets);
  const [prevTicketsLoading, setPrevTicketsLoading] = useState(false);

  async function saveFeed() {
    setFeedLoading(true);
    setFeedMsg(null);
    try {
      const res = await fetch(`/api/admin/services/${serviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedUrl: feedUrl.trim() || null }),
      });
      if (res.ok) {
        setFeedMsg({ type: 'success', text: 'Flux enregistre.' });
        setFeedDirty(false);
        onUpdate();
      } else {
        const data = await res.json();
        setFeedMsg({ type: 'error', text: data.error || 'Erreur.' });
      }
    } catch {
      setFeedMsg({ type: 'error', text: 'Erreur de connexion.' });
    }
    setFeedLoading(false);
    setTimeout(() => setFeedMsg(null), 3000);
  }

  async function deleteFeed() {
    setFeedLoading(true);
    try {
      const res = await fetch(`/api/admin/services/${serviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedUrl: null }),
      });
      if (res.ok) {
        setFeedUrl('');
        setFeedDirty(false);
        setFeedMsg({ type: 'success', text: 'Flux supprime.' });
        onUpdate();
      }
    } catch {
      setFeedMsg({ type: 'error', text: 'Erreur.' });
    }
    setFeedLoading(false);
    setTimeout(() => setFeedMsg(null), 3000);
  }

  async function saveTicker() {
    setTickerLoading(true);
    setTickerMsg(null);
    try {
      const res = await fetch(`/api/admin/services/${serviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tickerMessage: ticker.trim() || null,
          tickerPosition,
          tickerHeight,
          tickerBgColor,
          tickerTextColor,
          tickerFontSize,
        }),
      });
      if (res.ok) {
        setTickerMsg({ type: 'success', text: 'Message enregistre.' });
        setTickerDirty(false);
        onUpdate();
      } else {
        const data = await res.json();
        setTickerMsg({ type: 'error', text: data.error || 'Erreur.' });
      }
    } catch {
      setTickerMsg({ type: 'error', text: 'Erreur de connexion.' });
    }
    setTickerLoading(false);
    setTimeout(() => setTickerMsg(null), 3000);
  }

  async function togglePreviousTickets() {
    setPrevTicketsLoading(true);
    try {
      const res = await fetch(`/api/admin/services/${serviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showPreviousTickets: !showPrevTickets }),
      });
      if (res.ok) {
        setShowPrevTickets(!showPrevTickets);
        onUpdate();
      }
    } catch {
      // ignore
    }
    setPrevTicketsLoading(false);
  }

  async function deleteTicker() {
    setTickerLoading(true);
    try {
      const res = await fetch(`/api/admin/services/${serviceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tickerMessage: null }),
      });
      if (res.ok) {
        setTicker('');
        setTickerDirty(false);
        setTickerMsg({ type: 'success', text: 'Message supprime.' });
        onUpdate();
      }
    } catch {
      setTickerMsg({ type: 'error', text: 'Erreur.' });
    }
    setTickerLoading(false);
    setTimeout(() => setTickerMsg(null), 3000);
  }

  return (
    <div className="mt-3 space-y-4 border-t border-gray-100 pt-3">
      {/* Previous tickets column */}
      <div className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
        <div>
          <p className="text-xs font-medium text-gray-700">Colonne tickets precedents</p>
          <p className="text-[10px] text-gray-400">Affiche les 3 derniers appels sur l&apos;ecran public</p>
        </div>
        <button
          onClick={togglePreviousTickets}
          disabled={prevTicketsLoading}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
            showPrevTickets
              ? 'bg-green-100 text-green-700 hover:bg-green-200'
              : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
          }`}
        >
          {prevTicketsLoading ? '...' : showPrevTickets ? 'Active' : 'Desactive'}
        </button>
      </div>

      {/* Feed URL */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-medium text-gray-500">
            Flux d&apos;actualites (bandeau lateral sur l&apos;ecran public)
          </p>
          {initialFeedUrl && (
            <button
              onClick={async () => {
                setFeedLoading(true);
                const res = await fetch(`/api/admin/services/${serviceId}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ feedActive: !feedActive }),
                });
                if (res.ok) {
                  setFeedActive(!feedActive);
                  onUpdate();
                }
                setFeedLoading(false);
              }}
              disabled={feedLoading}
              className={`rounded-lg px-2 py-1 text-xs font-medium ${
                feedActive
                  ? 'bg-green-100 text-green-700 hover:bg-green-200'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              {feedActive ? 'Actif' : 'Desactive'}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="url"
            value={feedUrl}
            onChange={(e) => {
              setFeedUrl(e.target.value);
              setFeedDirty(true);
            }}
            placeholder="https://url/json"
            className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:border-primary-500 focus:outline-none"
          />
          <button
            onClick={saveFeed}
            disabled={feedLoading || !feedDirty}
            className="rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-600 disabled:opacity-50"
          >
            {feedLoading ? '...' : 'Enregistrer'}
          </button>
          {initialFeedUrl && (
            <button
              onClick={deleteFeed}
              disabled={feedLoading}
              className="rounded-lg px-2 py-1.5 text-xs text-red-600 hover:bg-red-50"
            >
              Supprimer
            </button>
          )}
        </div>
        {feedMsg && (
          <p className={`mt-1 text-xs ${feedMsg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
            {feedMsg.text}
          </p>
        )}
      </div>

      {/* Ticker message */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-medium text-gray-500">
            Message defilant urgent
          </p>
          {(initialTickerMessage || ticker) && (
            <button
              onClick={async () => {
                setTickerLoading(true);
                const res = await fetch(`/api/admin/services/${serviceId}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ tickerActive: !tickerActive }),
                });
                if (res.ok) {
                  setTickerActive(!tickerActive);
                  onUpdate();
                }
                setTickerLoading(false);
              }}
              disabled={tickerLoading}
              className={`rounded-lg px-2 py-1 text-xs font-medium ${
                tickerActive
                  ? 'bg-green-100 text-green-700 hover:bg-green-200'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              {tickerActive ? 'Actif' : 'Desactive'}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={ticker}
            onChange={(e) => {
              setTicker(e.target.value);
              setTickerDirty(true);
            }}
            placeholder="Ex: Fermeture exceptionnelle a 16h aujourd'hui"
            className="flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:border-primary-500 focus:outline-none"
          />
          <button
            onClick={saveTicker}
            disabled={tickerLoading || (!tickerDirty && !ticker.trim())}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-50"
          >
            {tickerLoading ? '...' : 'Publier'}
          </button>
          {(initialTickerMessage || ticker) && (
            <button
              onClick={deleteTicker}
              disabled={tickerLoading}
              className="rounded-lg px-2 py-1.5 text-xs text-red-600 hover:bg-red-50"
            >
              Supprimer
            </button>
          )}
        </div>

        {/* Ticker settings toggle */}
        <button
          type="button"
          onClick={() => setShowTickerSettings(!showTickerSettings)}
          className="mt-2 flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700"
        >
          <svg
            className={`h-3.5 w-3.5 transition-transform ${showTickerSettings ? 'rotate-90' : ''}`}
            fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
          Personnaliser l&apos;apparence
        </button>

        {showTickerSettings && (
          <div className="mt-2 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-500">Position</label>
                <select
                  value={tickerPosition}
                  onChange={(e) => { setTickerPosition(e.target.value); setTickerDirty(true); }}
                  className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs focus:border-primary-500 focus:outline-none"
                >
                  <option value="top">Haut</option>
                  <option value="middle">Milieu</option>
                  <option value="bottom">Bas</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-500">Hauteur</label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={30}
                    max={120}
                    value={tickerHeight}
                    onChange={(e) => { setTickerHeight(Number(e.target.value)); setTickerDirty(true); }}
                    className="flex-1"
                  />
                  <span className="w-10 text-right text-xs text-gray-500">{tickerHeight}px</span>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-500">Couleur du bandeau</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tickerBgColor}
                    onChange={(e) => { setTickerBgColor(e.target.value); setTickerDirty(true); }}
                    className="h-8 w-8 cursor-pointer rounded border border-gray-300"
                  />
                  <input
                    type="text"
                    value={tickerBgColor}
                    onChange={(e) => { setTickerBgColor(e.target.value); setTickerDirty(true); }}
                    className="w-20 rounded border border-gray-300 px-2 py-1 text-xs uppercase focus:border-primary-500 focus:outline-none"
                    maxLength={7}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-500">Couleur du texte</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tickerTextColor}
                    onChange={(e) => { setTickerTextColor(e.target.value); setTickerDirty(true); }}
                    className="h-8 w-8 cursor-pointer rounded border border-gray-300"
                  />
                  <input
                    type="text"
                    value={tickerTextColor}
                    onChange={(e) => { setTickerTextColor(e.target.value); setTickerDirty(true); }}
                    className="w-20 rounded border border-gray-300 px-2 py-1 text-xs uppercase focus:border-primary-500 focus:outline-none"
                    maxLength={7}
                  />
                </div>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-gray-500">Taille du texte</label>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={12}
                    max={60}
                    value={tickerFontSize}
                    onChange={(e) => { setTickerFontSize(Number(e.target.value)); setTickerDirty(true); }}
                    className="flex-1"
                  />
                  <span className="w-10 text-right text-xs text-gray-500">{tickerFontSize}px</span>
                </div>
              </div>
            </div>

            {/* Preview */}
            <div className="overflow-hidden rounded-lg border border-gray-200">
              <p className="bg-white px-2 py-1 text-xs font-medium text-gray-400">Apercu</p>
              <div
                className="overflow-hidden"
                style={{
                  backgroundColor: tickerBgColor,
                  height: `${Math.min(tickerHeight, 60)}px`,
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0 12px',
                }}
              >
                <span
                  style={{
                    color: tickerTextColor,
                    fontSize: `${Math.min(tickerFontSize, 20)}px`,
                    fontWeight: 'bold',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {ticker || 'Apercu du message defilant...'}
                </span>
              </div>
            </div>
          </div>
        )}

        {tickerMsg && (
          <p className={`mt-1 text-xs ${tickerMsg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
            {tickerMsg.text}
          </p>
        )}
      </div>
    </div>
  );
}

function ResetServiceButton({ serviceId }: { serviceId: string }) {
  const [resetting, setResetting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  async function handleReset() {
    setResetting(true);
    await fetch('/api/admin/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId }),
    });
    setResetting(false);
    setShowConfirm(false);
  }

  return (
    <div className="mt-3 border-t border-gray-100 pt-3">
      {!showConfirm ? (
        <button
          onClick={() => setShowConfirm(true)}
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-100"
        >
          Reinitialiser la file
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-600">Annuler tous les tickets en attente ?</span>
          <button
            onClick={handleReset}
            disabled={resetting}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {resetting ? 'Reinitialisation...' : 'Confirmer'}
          </button>
          <button
            onClick={() => setShowConfirm(false)}
            className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-200"
          >
            Annuler
          </button>
        </div>
      )}
    </div>
  );
}

export default function ServicesPanel({ serviceScope }: { serviceScope?: string | null }) {
  const [services, setServices] = useState<Service[]>([]);
  const [name, setName] = useState('');
  const [prefix, setPrefix] = useState('');
  const [loading, setLoading] = useState(false);
  const [expandedHours, setExpandedHours] = useState<string | null>(null);
  const [expandedLinks, setExpandedLinks] = useState<string | null>(null);
  const [expandedDisplay, setExpandedDisplay] = useState<string | null>(null);
  const [expandedCounters, setExpandedCounters] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPrefix, setEditPrefix] = useState('');

  const fetchServices = useCallback(async () => {
    const res = await fetch('/api/admin/services');
    if (res.ok) {
      const data = await res.json();
      const all = data.services as Service[];
      setServices(serviceScope ? all.filter((s) => s.id === serviceScope) : all);
    }
  }, [serviceScope]);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const res = await fetch('/api/admin/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, prefix }),
    });
    if (res.ok) {
      setName('');
      setPrefix('');
      await fetchServices();
    }
    setLoading(false);
  }

  async function toggleActive(id: string, isActive: boolean) {
    await fetch(`/api/admin/services/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !isActive }),
    });
    await fetchServices();
  }

  async function handleDelete(id: string) {
    setDeleteError(null);
    const res = await fetch(`/api/admin/services/${id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setDeleteConfirm(null);
      await fetchServices();
    } else {
      const data = await res.json();
      setDeleteError(data.error || 'Erreur lors de la suppression.');
    }
  }

  function startEdit(s: Service) {
    setEditingId(s.id);
    setEditName(s.name);
    setEditPrefix(s.prefix);
  }

  async function handleEdit(id: string) {
    const res = await fetch(`/api/admin/services/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editName, prefix: editPrefix }),
    });
    if (res.ok) {
      setEditingId(null);
      await fetchServices();
    }
  }

  function toggleHours(id: string) {
    setExpandedHours((prev) => (prev === id ? null : id));
  }

  function toggleLinks(id: string) {
    setExpandedLinks((prev) => (prev === id ? null : id));
  }

  function toggleDisplay(id: string) {
    setExpandedDisplay((prev) => (prev === id ? null : id));
  }

  function toggleCounters(id: string) {
    setExpandedCounters((prev) => (prev === id ? null : id));
  }

  return (
    <div className="space-y-6">
      {/* Create form (admin only) */}
      {!serviceScope && (
        <form onSubmit={handleCreate} className="flex gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom du service"
            required
            className="h-10 flex-1 rounded-lg border border-gray-300 px-3 text-sm focus:border-primary-500 focus:outline-none"
          />
          <input
            type="text"
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            placeholder="Prefixe"
            maxLength={5}
            className="h-10 w-20 rounded-lg border border-gray-300 px-3 text-sm focus:border-primary-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="h-10 rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white hover:bg-primary-600 disabled:opacity-50"
          >
            Ajouter
          </button>
        </form>
      )}

      {/* List */}
      <div className="space-y-2">
        {services.map((s) => (
          <div
            key={s.id}
            className={`rounded-xl bg-white p-4 shadow-sm ${!s.isActive ? 'opacity-50' : ''}`}
          >
            {editingId === s.id ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Nom du service"
                  className="h-10 flex-1 rounded-lg border border-gray-300 px-3 text-sm focus:border-primary-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={editPrefix}
                  onChange={(e) => setEditPrefix(e.target.value)}
                  placeholder="Prefixe"
                  maxLength={5}
                  className="h-10 w-20 rounded-lg border border-gray-300 px-3 text-sm focus:border-primary-500 focus:outline-none"
                />
                <button
                  onClick={() => handleEdit(s.id)}
                  disabled={!editName.trim()}
                  className="h-10 rounded-lg bg-primary-500 px-4 text-sm font-semibold text-white hover:bg-primary-600 disabled:opacity-50"
                >
                  Enregistrer
                </button>
                <button
                  onClick={() => setEditingId(null)}
                  className="h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {s.connectedAgents > 0 && (
                    <span className="h-3 w-3 shrink-0 rounded-full bg-green-500" title="Agent(s) connecte(s)" />
                  )}
                  <div>
                    <span className="font-medium text-gray-900">{s.name}</span>
                    {s.prefix && <span className="ml-2 text-xs text-gray-400">({s.prefix})</span>}
                    <p className="text-xs text-gray-500">
                      {s._count.agents} agent(s) - Guichets actifs : {s.activeCounters}/{s._count.counters}
                      {s.feedUrl && (
                        <span className={`ml-2 ${s.feedActive ? 'text-primary-600' : 'text-gray-400'}`}>
                          {s.feedActive ? 'Flux actif' : 'Flux desactive'}
                        </span>
                      )}
                      {s.tickerMessage && (
                        <span className="ml-2 text-red-500">Message urgent</span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => startEdit(s)}
                    className="h-8 rounded-lg bg-gray-100 px-3 text-xs font-medium text-gray-600 hover:bg-gray-200"
                  >
                    Modifier
                  </button>
                  <button
                    onClick={() => toggleCounters(s.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-medium ${
                      expandedCounters === s.id
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Guichets
                  </button>
                  <button
                    onClick={() => toggleDisplay(s.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-medium ${
                      expandedDisplay === s.id
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Affichage
                  </button>
                  <button
                    onClick={() => toggleLinks(s.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-medium ${
                      expandedLinks === s.id
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Liens / QR
                  </button>
                  <button
                    onClick={() => toggleHours(s.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-medium ${
                      expandedHours === s.id
                        ? 'bg-primary-100 text-primary-700'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Horaires
                  </button>
                  <button
                    onClick={() => toggleActive(s.id, s.isActive)}
                    className={`h-8 rounded-lg px-3 text-xs font-medium ${
                      s.isActive
                        ? 'bg-red-50 text-red-600 hover:bg-red-100'
                        : 'bg-green-50 text-green-600 hover:bg-green-100'
                    }`}
                  >
                    {s.isActive ? 'Desactiver' : 'Activer'}
                  </button>
                  {serviceScope ? null : deleteConfirm === s.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="h-8 rounded-lg bg-red-600 px-3 text-xs font-medium text-white hover:bg-red-700"
                      >
                        Confirmer
                      </button>
                      <button
                        onClick={() => {
                          setDeleteConfirm(null);
                          setDeleteError(null);
                        }}
                        className="h-8 rounded-lg bg-gray-100 px-3 text-xs font-medium text-gray-600 hover:bg-gray-200"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setDeleteConfirm(s.id);
                        setDeleteError(null);
                      }}
                      className="h-8 rounded-lg bg-red-50 px-3 text-xs font-medium text-red-600 hover:bg-red-100"
                    >
                      Supprimer
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Delete error message */}
            {deleteError && deleteConfirm === s.id && (
              <p className="mt-2 text-xs font-medium text-red-600">{deleteError}</p>
            )}

            {/* Reset queue for this service */}
            <ResetServiceButton serviceId={s.id} />

            {/* Counters editor */}
            {expandedCounters === s.id && <CountersEditor serviceId={s.id} />}

            {/* Display settings (feed + ticker) */}
            {expandedDisplay === s.id && (
              <DisplaySettings
                serviceId={s.id}
                initialFeedUrl={s.feedUrl}
                initialFeedActive={s.feedActive}
                initialTickerMessage={s.tickerMessage}
                initialTickerActive={s.tickerActive}
                initialTickerPosition={s.tickerPosition}
                initialTickerHeight={s.tickerHeight}
                initialTickerBgColor={s.tickerBgColor}
                initialTickerTextColor={s.tickerTextColor}
                initialTickerFontSize={s.tickerFontSize}
                initialShowPreviousTickets={s.showPreviousTickets}
                onUpdate={fetchServices}
                service={s}
              />
            )}

            {/* Service links and QR code */}
            {expandedLinks === s.id && <ServiceLinks serviceId={s.id} />}

            {/* Opening hours editor */}
            {expandedHours === s.id && <OpeningHoursEditor serviceId={s.id} />}
          </div>
        ))}
      </div>
    </div>
  );
}
