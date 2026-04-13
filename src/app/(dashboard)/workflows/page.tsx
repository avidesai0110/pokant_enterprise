'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Search, AlertTriangle, Info } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { getSavedWorkflows, isFavorite, toggleFavorite, isHidden, hideFromDashboard } from '@/lib/saved-workflows';
import { TaskResponse, WorkflowCard as WorkflowCardType, SavedWorkflow } from '@/lib/types';
import { WorkflowCard } from '@/components/workflows/workflow-card';
import { EmptyState } from '@/components/workflows/empty-state';
import { RunModal } from '@/components/workflows/run-modal';
import { Modal } from '@/components/shared/modal';
import { DEMO_WORKFLOWS, DEMO_SAVED } from '@/lib/demo-data';

function buildCards(tasks: TaskResponse[], saved: SavedWorkflow[]): WorkflowCardType[] {
  const savedMap = new Map(saved.map((s) => [s.task_id, s]));

  const cards: WorkflowCardType[] = tasks
    // Filter out failed runs and hidden cards from dashboard
    .filter((t) => !(t.status === 'failed' && !t.success) || savedMap.has(t.task_id))
    .filter((t) => !isHidden(t.task_id))
    .map((t) => {
      const sw = savedMap.get(t.task_id);
      return {
        task_id: t.task_id,
        name: sw?.name || t.task_description.slice(0, 50),
        description: sw?.description || '',
        goal: t.task_description,
        url: t.url,
        status: t.status,
        success: t.success,
        executor_mode: t.executor_mode,
        duration_ms: t.duration_ms,
        cost_cents: t.cost_cents,
        created_at: t.created_at,
        completed_at: t.completed_at,
        has_compiled_workflow: !!t.compiled_workflow,
        has_playwright_script: !!t.playwright_script,
        parameters: sw?.parameters || [],
        dominant_failure: t.dominant_failure,
        repair_count: t.repair_count,
        was_repaired: t.was_repaired,
        is_saved: !!sw,
        is_favorite: isFavorite(t.task_id),
      };
    });

  // Sort: favorites first, then saved, then by date
  cards.sort((a, b) => {
    if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
    if (a.is_saved !== b.is_saved) return a.is_saved ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  return cards;
}

export default function WorkflowsPage() {
  const { client, logout } = useAuth();
  const router = useRouter();
  const [cards, setCards] = useState<WorkflowCardType[]>([]);
  const [allTasks, setAllTasks] = useState<TaskResponse[]>([]);
  const [allSaved, setAllSaved] = useState<SavedWorkflow[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [runTarget, setRunTarget] = useState<WorkflowCardType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;

    async function load() {
      try {
        setError(null);
        const [{ tasks }, saved] = await Promise.all([
          client!.listTasks(50, 0),
          Promise.resolve(getSavedWorkflows()),
        ]);
        if (cancelled) return;

        if (tasks.length === 0 || process.env.NEXT_PUBLIC_DEMO_MODE === 'true') {
          setAllTasks(DEMO_WORKFLOWS);
          setAllSaved(DEMO_SAVED);
          setCards(buildCards(DEMO_WORKFLOWS, DEMO_SAVED));
          setIsDemo(true);
        } else {
          setAllTasks(tasks);
          setAllSaved(saved);
          setCards(buildCards(tasks, saved));
          setIsDemo(false);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          logout();
          router.replace('/login');
          return;
        }
        setAllTasks(DEMO_WORKFLOWS);
        setAllSaved(DEMO_SAVED);
        setCards(buildCards(DEMO_WORKFLOWS, DEMO_SAVED));
        setIsDemo(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [client, logout, router]);

  const rebuildCards = useCallback(() => {
    setCards(buildCards(allTasks, allSaved));
  }, [allTasks, allSaved]);

  const handleToggleFavorite = useCallback((taskId: string) => {
    toggleFavorite(taskId);
    rebuildCards();
  }, [rebuildCards]);

  const handleDelete = useCallback((taskId: string) => {
    setDeleteTarget(taskId);
  }, []);

  const confirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    hideFromDashboard(deleteTarget);
    rebuildCards();
    setDeleteTarget(null);
  }, [deleteTarget, rebuildCards]);

  const filtered = useMemo(() => {
    if (!search) return cards;
    const q = search.toLowerCase();
    return cards.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.url.toLowerCase().includes(q),
    );
  }, [cards, search]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-8 w-48 animate-pulse rounded bg-gray-200" />
          <div className="h-10 w-40 animate-pulse rounded-lg bg-gray-200" />
        </div>
        <div className="h-10 w-full animate-pulse rounded-lg bg-gray-200" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-56 animate-pulse rounded-xl bg-gray-200" />
          ))}
        </div>
      </div>
    );
  }

  if (!isDemo && cards.length === 0) {
    return <EmptyState />;
  }

  return (
    <div>
      {/* Network error banner */}
      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button
            onClick={() => window.location.reload()}
            className="ml-auto text-sm font-medium text-amber-700 hover:text-amber-900"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Demo banner */}
      {isDemo && !error && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <Info className="h-4 w-4 shrink-0" />
          <span>Showing example automations. Create your first real automation to get started.</span>
        </div>
      )}

      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Your Automations</h1>
        <Link
          href="/create"
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          <Plus className="h-4 w-4" />
          New Automation
        </Link>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Search automations..."
          className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((card) => (
          <WorkflowCard
            key={card.task_id}
            workflow={card}
            onRun={() => setRunTarget(card)}
            onToggleFavorite={handleToggleFavorite}
            onDelete={handleDelete}
          />
        ))}
      </div>

      {filtered.length === 0 && (
        <p className="py-12 text-center text-gray-500">No automations match your search.</p>
      )}

      {/* Run Modal */}
      <RunModal
        workflow={runTarget}
        isOpen={!!runTarget}
        onClose={() => setRunTarget(null)}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Remove from Dashboard"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            This will remove the automation from your dashboard. You can still find it in All Runs.
          </p>
          <div className="flex justify-end gap-3">
            <button
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Cancel
            </button>
            <button
              onClick={confirmDelete}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              Remove
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
