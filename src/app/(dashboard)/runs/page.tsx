'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, AlertTriangle, ExternalLink } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { TaskResponse } from '@/lib/types';
import { timeAgo, formatDuration, getDomain, getFaviconUrl, humanizeFailure } from '@/lib/helpers';

function StatusBadge({ status, success }: { status: string; success: boolean | null }) {
  const colors: Record<string, string> = {
    queued: 'bg-gray-100 text-gray-700',
    running: 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    failed: 'bg-red-100 text-red-700',
    cancelled: 'bg-yellow-100 text-yellow-700',
  };
  const label = status === 'completed' && success ? 'completed' : status;
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-700'}`}>
      {label}
    </span>
  );
}

type FilterStatus = 'all' | 'completed' | 'failed' | 'running' | 'queued';

const FILTERS: { value: FilterStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'running', label: 'Running' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'queued', label: 'Queued' },
];

export default function RunsPage() {
  const { client, logout } = useAuth();
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('all');

  useEffect(() => {
    if (!client) return;
    let cancelled = false;

    async function load() {
      try {
        setError(null);
        const { tasks: data } = await client!.listTasks(100, 0);
        if (!cancelled) setTasks(data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          logout();
          router.replace('/login');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load runs');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [client, logout, router]);

  const filtered = useMemo(() => {
    let result = tasks;
    if (filter !== 'all') {
      result = result.filter((t) => t.status === filter);
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (t) =>
          t.task_description.toLowerCase().includes(q) ||
          t.url.toLowerCase().includes(q) ||
          t.task_id.toLowerCase().includes(q),
      );
    }
    return result;
  }, [tasks, filter, search]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-32 animate-pulse rounded bg-gray-200" />
        <div className="h-10 w-full animate-pulse rounded-lg bg-gray-200" />
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="h-16 animate-pulse rounded-lg bg-gray-200" />
        ))}
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">All Runs</h1>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button
            onClick={() => window.location.reload()}
            className="ml-auto text-sm font-medium text-red-600 hover:text-red-800"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Filters + Search */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex gap-1 rounded-lg border border-gray-200 bg-white p-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                filter === f.value
                  ? 'bg-gray-900 text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by goal, URL, or task ID..."
            className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      {filtered.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50 text-left text-gray-500">
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Goal</th>
                <th className="px-4 py-3 font-medium">Site</th>
                <th className="px-4 py-3 font-medium">Started</th>
                <th className="px-4 py-3 font-medium">Duration</th>
                <th className="px-4 py-3 font-medium">Cost</th>
                <th className="px-4 py-3 font-medium">Error</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((task) => (
                <tr key={task.task_id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <StatusBadge status={task.status} success={task.success} />
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-gray-700">
                    {task.task_description.slice(0, 60)}
                    {task.task_description.length > 60 ? '...' : ''}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={getFaviconUrl(task.url)} alt="" className="h-4 w-4" />
                      <span className="text-gray-500">{getDomain(task.url)}</span>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                    {timeAgo(task.created_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                    {formatDuration(task.duration_ms)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                    {task.cost_cents ? `$${(task.cost_cents / 100).toFixed(2)}` : '—'}
                  </td>
                  <td className="max-w-[140px] truncate px-4 py-3 text-xs text-red-600">
                    {task.dominant_failure ? humanizeFailure(task.dominant_failure) : task.error ? task.error.slice(0, 40) : ''}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/runs/${task.task_id}`}
                      className="flex items-center gap-1 text-blue-600 hover:text-blue-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="py-16 text-center">
          <p className="text-gray-500">
            {tasks.length === 0
              ? 'No runs yet. Create an automation to get started.'
              : 'No runs match your filters.'}
          </p>
        </div>
      )}

      <p className="mt-4 text-xs text-gray-400">
        Showing {filtered.length} of {tasks.length} runs
      </p>
    </div>
  );
}
