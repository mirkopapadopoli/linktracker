import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

const BASE = '/api'

function getSecret(): string | undefined {
  return sessionStorage.getItem('lt_secret') ?? undefined
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(getSecret() ? { Authorization: `Bearer ${getSecret()}` } : {}),
      ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
      ...options?.headers,
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message ?? `HTTP ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

// Types
export interface Link {
  id: string
  url: string
  name: string | null
  targetDaily: number
  totalTarget: number
  active: boolean
  blocked: boolean
  createdAt: string
  sentToday: number
  totalSent: number
  queuedJobs: number
}

export interface LinkEvent {
  id: string
  linkId: string
  event: 'started' | 'paused' | 'completed' | 'blocked' | 'unblocked'
  timestamp: string
  note: string | null
}

export interface ClickLog {
  id: string
  linkId: string
  timestamp: string
  ipUsed: string | null
  userAgentUsed: string | null
  referrer: string | null
  success: boolean
  errorMessage: string | null
  durationMs: number | null
  link?: { url: string }
}

export interface Stats {
  totalClicks: number
  clicksToday: number
  activeLinks: number
  recentLogs: ClickLog[]
}

export interface QueueStatus {
  waiting: number
  active: number
  completed: number
  failed: number
  delayed: number
}

// Hooks
export function useStats() {
  return useQuery<{ data: Stats }>({
    queryKey: ['stats'],
    queryFn: () => request('/stats'),
    refetchInterval: 5000,
  })
}

export function useLinks() {
  return useQuery<{ data: Link[] }>({
    queryKey: ['links'],
    queryFn: () => request('/links'),
  })
}

export function useLinkLogs(linkId: string) {
  return useQuery<{ data: ClickLog[] }>({
    queryKey: ['logs', linkId],
    queryFn: () => request(`/links/${linkId}/logs?limit=50`),
    enabled: !!linkId,
  })
}

export function useQueueStatus() {
  return useQuery<{ data: QueueStatus }>({
    queryKey: ['queue-status'],
    queryFn: () => request('/queue/status'),
    refetchInterval: 5000,
  })
}

export function useCreateLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { url: string; name?: string; targetDaily: number; totalTarget: number }) =>
      request('/links', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['links'] }),
  })
}

export function useUpdateLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; url?: string; name?: string; targetDaily?: number; totalTarget?: number; active?: boolean; blocked?: boolean }) =>
      request(`/links/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['links'] }),
  })
}

export function useDeleteLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => request(`/links/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['links'] }),
  })
}

export function useScheduleLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => request(`/links/${id}/schedule`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['queue-status'] })
      qc.invalidateQueries({ queryKey: ['links'] })
    },
  })
}

export function useStopLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => request(`/links/${id}/stop`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['queue-status'] })
      qc.invalidateQueries({ queryKey: ['links'] })
    },
  })
}

export interface ErrorLogsFilters {
  linkId?: string
  date?: string
  search?: string
  limit?: number
  offset?: number
}

export interface ErrorLogsResponse {
  data: (ClickLog & { link: { url: string } | null })[]
  total: number
  limit: number
  offset: number
}

export function useLinkEvents(linkId: string) {
  return useQuery<{ data: LinkEvent[] }>({
    queryKey: ['link-events', linkId],
    queryFn: () => request(`/links/${linkId}/events?limit=30`),
    enabled: !!linkId,
  })
}

export function useErrorLogs(filters: ErrorLogsFilters) {
  const params = new URLSearchParams()
  if (filters.linkId) params.set('linkId', filters.linkId)
  if (filters.date) params.set('date', filters.date)
  if (filters.search) params.set('search', filters.search)
  if (filters.limit != null) params.set('limit', String(filters.limit))
  if (filters.offset != null) params.set('offset', String(filters.offset))

  return useQuery<ErrorLogsResponse>({
    queryKey: ['error-logs', filters],
    queryFn: () => request(`/error-logs?${params.toString()}`),
  })
}

export interface AnalyticsData {
  daily: { date: string; success: number; failed: number }[]
  hourly: { hour: number; label: string; count: number }[]
  links: { id: string; url: string; totalTarget: number; totalSent: number; totalFailed: number }[]
}

export interface AnalyticsFilters {
  days: number
  hourlyDays: number
  linkId?: string
}

export function useAnalytics(filters: AnalyticsFilters) {
  const params = new URLSearchParams({
    days: String(filters.days),
    hourlyDays: String(filters.hourlyDays),
    ...(filters.linkId ? { linkId: filters.linkId } : {}),
  })
  return useQuery<{ data: AnalyticsData }>({
    queryKey: ['analytics', filters],
    queryFn: () => request(`/analytics?${params.toString()}`),
    refetchInterval: 60_000,
  })
}

export function useQueueAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (action: 'pause' | 'resume' | 'clean' | 'schedule-all' | 'drain') =>
      request(`/queue/${action}`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['queue-status'] })
      qc.invalidateQueries({ queryKey: ['links'] })
    },
  })
}
