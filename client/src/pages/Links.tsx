import React, { useState } from 'react'
import { Plus, Trash2, PlayCircle, StopCircle, ToggleLeft, ToggleRight, Edit3, History, ShieldOff, Shield } from 'lucide-react'
import {
  useLinks,
  useCreateLink,
  useUpdateLink,
  useDeleteLink,
  useScheduleLink,
  useStopLink,
  useLinkEvents,
  type Link,
  type LinkEvent,
} from '../api/client'

function ProgressBar({ sent, total, today, dailyTarget }: { sent: number; total: number; today: number; dailyTarget: number }) {
  if (total === 0) {
    return (
      <div className="flex flex-col gap-1">
        <span className="text-xs text-zinc-400">{sent.toLocaleString()} totali · {today} oggi</span>
        <span className="text-xs text-zinc-600">{dailyTarget}/giorno · nessun target</span>
      </div>
    )
  }
  const pct = Math.min(100, (sent / total) * 100)
  const done = sent >= total
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="flex-1 bg-zinc-800 rounded-full h-1.5">
          <div
            className={`h-1.5 rounded-full transition-all ${done ? 'bg-zinc-500' : 'bg-emerald-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs text-zinc-400 whitespace-nowrap">
          {sent.toLocaleString()}/{total.toLocaleString()}
        </span>
      </div>
      <span className="text-xs text-zinc-600">
        {done ? 'Completato' : `${today} oggi · ${dailyTarget}/giorno`}
      </span>
    </div>
  )
}

function LinkModal({
  initialLink,
  onClose,
  onSave,
}: {
  initialLink?: Link
  onClose: () => void
  onSave: (data: { url: string; name?: string; targetDaily: number; totalTarget: number }) => Promise<void>
}) {
  const [url, setUrl] = useState(initialLink?.url ?? '')
  const [name, setName] = useState(initialLink?.name ?? '')
  const [target, setTarget] = useState(initialLink?.targetDaily ?? 100)
  const [totalTarget, setTotalTarget] = useState(initialLink?.totalTarget ?? 0)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async () => {
    setError(null)
    setSaving(true)
    try {
      await onSave({ url, name: name.trim() || undefined, targetDaily: target, totalTarget })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div data-testid="link-modal" className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 w-full max-w-md shadow-2xl">
        <h2 className="text-lg font-semibold text-zinc-100 mb-5">
          {initialLink ? 'Edit Link' : 'Add Link'}
        </h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Nome</label>
            <input
              data-testid="modal-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="es. Campagna Giugno"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">URL</label>
            <input
              data-testid="modal-url-input"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/tracking-link"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Total Target Clicks</label>
            <input
              data-testid="modal-total-target-input"
              type="number"
              min={1}
              max={10000000}
              value={totalTarget || ''}
              onChange={(e) => setTotalTarget(Number(e.target.value))}
              placeholder="es. 500"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>
          <div>
            <label className="block text-sm text-zinc-400 mb-1.5">Daily Rate (click/giorno)</label>
            <input
              data-testid="modal-daily-rate-input"
              type="number"
              min={1}
              max={100000}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>
          {error && (
            <p data-testid="modal-error" className="text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button
            data-testid="modal-cancel-btn"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-sm text-zinc-400 hover:text-zinc-100 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            data-testid="modal-save-btn"
            onClick={handleSubmit}
            disabled={!url || saving}
            className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors font-medium"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

function LinkStatus({ link, onToggle }: { link: Link; onToggle: (link: Link) => void }) {
  const completed = link.totalTarget > 0 && link.totalSent >= link.totalTarget
  const running = link.queuedJobs > 0

  if (link.blocked) {
    return <span className="text-xs font-medium text-orange-400">Bloccato</span>
  }
  if (completed) {
    return <span className="text-xs font-medium text-zinc-500">Completato</span>
  }
  if (!link.active) {
    return (
      <button data-testid={`toggle-link-btn-${link.id}`} onClick={() => onToggle(link)} className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-300 transition-colors">
        <ToggleLeft size={18} />
        Paused
      </button>
    )
  }
  if (running) {
    return (
      <div className="flex flex-col gap-0.5">
        <button data-testid={`toggle-link-btn-${link.id}`} onClick={() => onToggle(link)} className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors">
          <ToggleRight size={18} />
          Running
        </button>
        <span className="text-xs text-blue-400">{link.queuedJobs} in coda</span>
      </div>
    )
  }
  return (
    <button data-testid={`toggle-link-btn-${link.id}`} onClick={() => onToggle(link)} className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors">
      <ToggleRight size={18} />
      Idle
    </button>
  )
}

const EVENT_LABELS: Record<string, { label: string; color: string }> = {
  started:   { label: 'Avviato',    color: 'text-emerald-400' },
  paused:    { label: 'Pausa',      color: 'text-zinc-400' },
  completed: { label: 'Completato', color: 'text-blue-400' },
  blocked:   { label: 'Bloccato',   color: 'text-orange-400' },
  unblocked: { label: 'Sbloccato',  color: 'text-zinc-300' },
}

function LinkHistoryPanel({ linkId }: { linkId: string }) {
  const { data, isLoading } = useLinkEvents(linkId)
  const events = data?.data ?? []

  if (isLoading) return <span className="text-xs text-zinc-500">Caricamento...</span>
  if (!events.length) return <span className="text-xs text-zinc-500">Nessun evento registrato.</span>

  return (
    <div className="flex flex-col gap-1.5">
      {events.map((ev: LinkEvent) => {
        const meta = EVENT_LABELS[ev.event] ?? { label: ev.event, color: 'text-zinc-400' }
        return (
          <div key={ev.id} className="flex items-start gap-3 text-xs">
            <span className="text-zinc-600 whitespace-nowrap w-32 shrink-0">
              {new Date(ev.timestamp).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
            <span className={`font-medium w-20 shrink-0 ${meta.color}`}>{meta.label}</span>
            {ev.note && <span className="text-zinc-500">{ev.note}</span>}
          </div>
        )
      })}
    </div>
  )
}

export default function Links() {
  const { data, isLoading } = useLinks()
  const createLink = useCreateLink()
  const updateLink = useUpdateLink()
  const deleteLink = useDeleteLink()
  const scheduleLink = useScheduleLink()
  const stopLink = useStopLink()

  const [showModal, setShowModal] = useState(false)
  const [editingLink, setEditingLink] = useState<Link | null>(null)
  const [schedulingId, setSchedulingId] = useState<string | null>(null)
  const [stoppingId, setStoppingId] = useState<string | null>(null)
  const [scheduleMsg, setScheduleMsg] = useState<{ id: string; text: string; ok: boolean } | null>(null)
  const [tab, setTab] = useState<'active' | 'completed'>('active')
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null)

  const links = data?.data ?? []
  const activeLinks = links.filter(l => !(l.totalTarget > 0 && l.totalSent >= l.totalTarget))
  const completedLinks = links.filter(l => l.totalTarget > 0 && l.totalSent >= l.totalTarget)
  const visibleLinks = tab === 'active' ? activeLinks : completedLinks

  const handleSave = async (linkData: { url: string; name?: string; targetDaily: number; totalTarget: number }) => {
    const isDuplicate = links.some((l) => l.url === linkData.url && l.id !== editingLink?.id)
    if (isDuplicate) {
      window.alert(`⚠️ URL duplicato rilevato.\nQuesto link esiste già (attivo o completato). Puoi comunque procedere.`)
    }
    if (editingLink) {
      await updateLink.mutateAsync({ id: editingLink.id, ...linkData })
    } else {
      await createLink.mutateAsync(linkData)
    }
    setShowModal(false)
    setEditingLink(null)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this link and all its logs?')) return
    await deleteLink.mutateAsync(id)
  }

  const handleToggle = async (link: Link) => {
    await updateLink.mutateAsync({ id: link.id, active: !link.active })
  }

  const handleSchedule = async (id: string) => {
    setSchedulingId(id)
    setScheduleMsg(null)
    try {
      const res = await scheduleLink.mutateAsync(id) as { data: { scheduled: number } }
      const n = res.data.scheduled
      setScheduleMsg({ id, text: n > 0 ? `${n} click aggiunti in coda` : 'Nessun click da schedulare (target raggiunto o orario fuori finestra)', ok: n > 0 })
    } catch (err) {
      setScheduleMsg({ id, text: err instanceof Error ? err.message : 'Errore', ok: false })
    } finally {
      setSchedulingId(null)
    }
  }

  const handleBlock = async (link: Link) => {
    await updateLink.mutateAsync({ id: link.id, blocked: !link.blocked })
  }

  const handleStop = async (id: string) => {
    setStoppingId(id)
    setScheduleMsg(null)
    try {
      const res = await stopLink.mutateAsync(id) as { data: { cancelled: number } }
      setScheduleMsg({ id, text: `${res.data.cancelled} job rimossi dalla coda`, ok: true })
    } catch (err) {
      setScheduleMsg({ id, text: err instanceof Error ? err.message : 'Errore', ok: false })
    } finally {
      setStoppingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-100">Links</h1>
        <button
          data-testid="add-link-btn"
          onClick={() => { setEditingLink(null); setShowModal(true) }}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium rounded-lg transition-colors"
        >
          <Plus size={15} />
          Add Link
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-zinc-800">
        <button
          onClick={() => setTab('active')}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
            tab === 'active'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-zinc-500 hover:text-zinc-300'
          }`}
        >
          Attivi ({activeLinks.length})
        </button>
        <button
          onClick={() => setTab('completed')}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
            tab === 'completed'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-zinc-500 hover:text-zinc-300'
          }`}
        >
          Completati ({completedLinks.length})
        </button>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="py-12 text-center text-zinc-500 text-sm">Loading...</div>
        ) : !links.length ? (
          <div data-testid="links-empty-state" className="py-16 text-center">
            <p className="text-zinc-500 text-sm mb-4">No links yet.</p>
            <button
              onClick={() => setShowModal(true)}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg transition-colors"
            >
              Add your first link
            </button>
          </div>
        ) : !visibleLinks.length ? (
          <div className="py-12 text-center text-zinc-500 text-sm">
            Nessun link in questa categoria.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-zinc-500 border-b border-zinc-800">
                <th className="py-3 px-5 text-left font-medium">Nome</th>
                <th className="py-3 px-5 text-left font-medium">URL</th>
                <th className="py-3 px-5 text-left font-medium w-56">Progress</th>
                <th className="py-3 px-5 text-left font-medium">Status</th>
                <th className="py-3 px-5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleLinks.map((link) => (
                <React.Fragment key={link.id}>
                  <tr data-testid={`link-row-${link.id}`} className="border-t border-zinc-800 hover:bg-zinc-800/30 transition-colors">
                    <td className="py-3.5 px-5 max-w-[180px]">
                      {link.name ? (
                        <span className="text-zinc-200 text-sm font-medium truncate block" title={link.name}>
                          {link.name}
                        </span>
                      ) : (
                        <span className="text-zinc-600 text-xs italic">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 max-w-[220px]">
                      <span className="text-zinc-400 text-xs font-mono truncate block" title={link.url}>
                        {link.url}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 w-56">
                      <ProgressBar
                        sent={link.totalSent}
                        total={link.totalTarget}
                        today={link.sentToday}
                        dailyTarget={link.targetDaily}
                      />
                    </td>
                    <td className="py-3.5 px-5">
                      <LinkStatus link={link} onToggle={handleToggle} />
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-2">
                        {link.queuedJobs > 0 ? (
                          <button
                            onClick={() => handleStop(link.id)}
                            disabled={stoppingId === link.id}
                            title="Ferma drip"
                            className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 rounded-lg transition-colors disabled:opacity-50"
                          >
                            <StopCircle size={13} className={stoppingId === link.id ? 'animate-spin' : ''} />
                            {stoppingId === link.id ? '...' : `Stop (${link.queuedJobs})`}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleSchedule(link.id)}
                            disabled={schedulingId === link.id || !link.active || link.blocked || (link.totalTarget > 0 && link.totalSent >= link.totalTarget)}
                            title="Avvia drip"
                            className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <PlayCircle size={13} className={schedulingId === link.id ? 'animate-spin' : ''} />
                            {schedulingId === link.id ? '...' : 'Start'}
                          </button>
                        )}
                        <button
                          onClick={() => handleBlock(link)}
                          title={link.blocked ? 'Sblocca' : 'Blocca'}
                          className={`p-1.5 transition-colors ${link.blocked ? 'text-orange-400 hover:text-orange-300' : 'text-zinc-500 hover:text-orange-400'}`}
                        >
                          {link.blocked ? <ShieldOff size={15} /> : <Shield size={15} />}
                        </button>
                        <button
                          data-testid={`edit-link-btn-${link.id}`}
                          onClick={() => { setEditingLink(link); setShowModal(true) }}
                          title="Edit"
                          className="p-1.5 text-zinc-500 hover:text-blue-400 transition-colors"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          onClick={() => setExpandedHistoryId(expandedHistoryId === link.id ? null : link.id)}
                          title="Storico eventi"
                          className={`p-1.5 transition-colors ${expandedHistoryId === link.id ? 'text-blue-400' : 'text-zinc-500 hover:text-blue-400'}`}
                        >
                          <History size={15} />
                        </button>
                        <button
                          data-testid={`delete-link-btn-${link.id}`}
                          onClick={() => handleDelete(link.id)}
                          title="Delete"
                          className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {scheduleMsg?.id === link.id && (
                    <tr className="border-t border-zinc-800/50">
                      <td colSpan={4} className="px-5 py-2">
                        <span className={`text-xs ${scheduleMsg.ok ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {scheduleMsg.text}
                        </span>
                        <button onClick={() => setScheduleMsg(null)} className="ml-3 text-xs text-zinc-600 hover:text-zinc-400">✕</button>
                      </td>
                    </tr>
                  )}
                  {expandedHistoryId === link.id && (
                    <tr className="border-t border-zinc-800/50 bg-zinc-900/60">
                      <td colSpan={4} className="px-5 py-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-medium text-zinc-400">Storico eventi</span>
                          <button onClick={() => setExpandedHistoryId(null)} className="text-xs text-zinc-600 hover:text-zinc-400">✕</button>
                        </div>
                        <LinkHistoryPanel linkId={link.id} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <LinkModal
          initialLink={editingLink ?? undefined}
          onClose={() => { setShowModal(false); setEditingLink(null) }}
          onSave={handleSave}
        />
      )}
    </div>
  )
}
