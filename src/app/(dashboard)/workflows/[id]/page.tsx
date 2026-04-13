'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronLeft,
  Play,
  Trash2,
  CheckCircle2,
  XCircle,
  Circle,
  Download,
  ExternalLink,
  AlertTriangle,
  Pencil,
  Lock,
  Check,
} from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { Modal } from '@/components/shared/modal';
import { TaskResponse, StepResponse, SavedWorkflow } from '@/lib/types';
import {
  humanizeAction,
  humanizeFailure,
  timeAgo,
  formatDuration,
  getDomain,
  getFaviconUrl,
} from '@/lib/helpers';
import { getSavedWorkflow, deleteSavedWorkflow, saveWorkflow } from '@/lib/saved-workflows';
import { RunModal } from '@/components/workflows/run-modal';
import { WorkflowCard as WorkflowCardType } from '@/lib/types';
import { extractParameters } from '@/lib/param-extractor';

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    queued: 'bg-gray-100 text-gray-700',
    running: 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    failed: 'bg-red-100 text-red-700',
    cancelled: 'bg-yellow-100 text-yellow-700',
  };
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-700'}`}>
      {status}
    </span>
  );
}

type TabKey = 'overview' | 'history' | 'steps';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'history', label: 'Run History' },
  { key: 'steps', label: 'Steps' },
];

function cleanStepText(text: string): string {
  // Remove "Perform unknown — " and "Scroll page — " prefixes from intent strings
  return text.replace(/^(?:Perform \w+|Scroll page)\s*—\s*/i, '');
}

function highlightParams(text: string) {
  const parts = text.split(/(\{\{.*?\}\})/g);
  return parts.map((part, i) =>
    part.startsWith('{{') && part.endsWith('}}') ? (
      <span key={i} className="font-medium text-blue-600">{part}</span>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export default function WorkflowDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { client, logout } = useAuth();
  const taskId = params.id;

  const [task, setTask] = useState<TaskResponse | null>(null);
  const [steps, setSteps] = useState<StepResponse[]>([]);
  const [saved, setSaved] = useState<SavedWorkflow | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [runTarget, setRunTarget] = useState<WorkflowCardType | null>(null);
  const [isEditingParams, setIsEditingParams] = useState(false);
  const [editedParamDefaults, setEditedParamDefaults] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!client || !taskId) return;
    let cancelled = false;

    async function load() {
      try {
        setError(null);
        const [t, s] = await Promise.all([
          client!.getTask(taskId),
          client!.getTaskSteps(taskId),
        ]);
        if (cancelled) return;
        setTask(t);
        setSteps(s);
        setSaved(getSavedWorkflow(taskId) ?? null);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          logout();
          router.replace('/login');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load workflow');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [client, taskId, logout, router]);

  const workflowName = saved?.name || task?.task_description?.slice(0, 60) || 'Loading...';

  function handleRunNow() {
    if (!task) return;
    const workflowParams = saved?.parameters?.length
      ? saved.parameters
      : extractParameters(task.task_description, task.compiled_workflow);

    const card: WorkflowCardType = {
      task_id: task.task_id,
      name: saved?.name || task.task_description.slice(0, 50),
      description: saved?.description || '',
      goal: task.task_description,
      url: task.url,
      status: task.status,
      success: task.success,
      executor_mode: task.executor_mode,
      duration_ms: task.duration_ms,
      cost_cents: task.cost_cents,
      created_at: task.created_at,
      completed_at: task.completed_at,
      has_compiled_workflow: !!task.compiled_workflow,
      has_playwright_script: !!task.playwright_script,
      parameters: workflowParams,
      dominant_failure: task.dominant_failure,
      repair_count: task.repair_count,
      was_repaired: task.was_repaired,
      is_saved: !!saved,
      is_favorite: false,
    };
    setRunTarget(card);
  }

  function handleDelete() {
    deleteSavedWorkflow(taskId);
    setShowDeleteConfirm(false);
    router.push('/workflows');
  }

  async function handleRetry() {
    if (!client || !task) return;
    try {
      setActionError(null);
      const newTask = await client.retryTask(task.task_id);
      router.push(`/runs/${newTask.task_id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
        router.replace('/login');
        return;
      }
      setActionError(err instanceof Error ? err.message : 'Failed to retry task');
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-pulse rounded bg-gray-200" />
          <div className="h-6 w-64 animate-pulse rounded bg-gray-200" />
          <div className="h-6 w-20 animate-pulse rounded-full bg-gray-200" />
        </div>
        <div className="flex gap-8 border-b border-gray-200 pb-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-5 w-20 animate-pulse rounded bg-gray-200" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 h-64 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-64 animate-pulse rounded-xl bg-gray-200" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <AlertTriangle className="mb-4 h-12 w-12 text-gray-400" />
        <h2 className="text-lg font-semibold text-gray-600">Something went wrong</h2>
        <p className="mt-1 text-sm text-gray-500">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <h2 className="text-lg font-semibold text-gray-600">Task not found</h2>
        <Link href="/workflows" className="mt-4 text-sm text-blue-600 hover:text-blue-800">
          Back to Automations
        </Link>
      </div>
    );
  }

  const compiledSteps = Array.isArray(task.compiled_workflow?.steps)
    ? (task.compiled_workflow.steps as { action?: string; action_type?: string; description?: string; intent?: string; value?: string; fill_value_template?: string }[])
    : null;

  return (
    <div>
      {/* Top bar */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/workflows" className="text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <span className="text-lg font-medium text-gray-900">{workflowName}</span>
          <StatusBadge status={task.status} />
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleRunNow}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            <Play className="h-4 w-4" />
            Run Now
          </button>
          {saved && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="flex items-center gap-1 text-sm text-red-500 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 rounded"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-8 flex gap-8 border-b border-gray-200">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`pb-3 text-sm focus:outline-none ${
              activeTab === tab.key
                ? 'border-b-2 border-blue-600 font-medium text-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Action error */}
      {actionError && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Left: Workflow Steps */}
          <div className="lg:col-span-2">
            <div className="rounded-xl border bg-white p-6">
              <h3 className="mb-4 font-semibold text-gray-900">Workflow Steps</h3>

              {compiledSteps ? (
                <div className="space-y-4">
                  {compiledSteps.map((cs, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-medium text-blue-700">
                        {i + 1}
                      </div>
                      <div className="pt-1">
                        <p className="text-sm text-gray-700">
                          {highlightParams(cleanStepText(cs.intent || cs.description || cs.action || `Step ${i + 1}`))}
                        </p>
                        {(cs.fill_value_template || cs.value) && /\{\{.*?\}\}/.test(cs.fill_value_template || cs.value || '') && (
                          <p className="mt-1 text-xs text-blue-600">{cs.fill_value_template || cs.value}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : steps.length > 0 ? (
                <div className="space-y-4">
                  {steps.map((step, i) => (
                    <div key={step.step_number} className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-medium text-blue-700">
                        {i + 1}
                      </div>
                      <p className="pt-1 text-sm text-gray-700">
                        {humanizeAction(step.action_type, step.description)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">
                  This workflow hasn&apos;t been run yet. Click &quot;Run Now&quot; to generate the step sequence.
                </p>
              )}
            </div>
          </div>

          {/* Right: Parameters + Details */}
          <div className="lg:col-span-1 space-y-6">
            {/* Parameters Card */}
            {(() => {
              const workflowParams = saved?.parameters?.length
                ? saved.parameters
                : extractParameters(task.task_description, task.compiled_workflow);
              if (workflowParams.length === 0) return null;

              return (
                <div className="rounded-xl border bg-white p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="font-semibold text-gray-900">Parameters</h3>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingParams) {
                          // Persist edited defaults to localStorage
                          const updatedParams = workflowParams.map((p) => ({
                            ...p,
                            default_value: editedParamDefaults[p.key] ?? p.default_value,
                          }));
                          const updatedSaved = {
                            task_id: taskId,
                            name: saved?.name || task.task_description.slice(0, 50),
                            description: saved?.description || '',
                            parameters: updatedParams,
                            saved_at: saved?.saved_at || new Date().toISOString(),
                            folder: saved?.folder,
                          };
                          saveWorkflow(updatedSaved);
                          setSaved(updatedSaved);
                          setIsEditingParams(false);
                        } else {
                          const defaults: Record<string, string> = {};
                          for (const p of workflowParams) {
                            defaults[p.key] = p.default_value;
                          }
                          setEditedParamDefaults(defaults);
                          setIsEditingParams(true);
                        }
                      }}
                      className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                    >
                      {isEditingParams ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Done
                        </>
                      ) : (
                        <>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Parameters
                        </>
                      )}
                    </button>
                  </div>
                  <div className="space-y-3">
                    {workflowParams.map((param) => (
                      <div key={param.key}>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-medium text-gray-700">{param.label}</span>
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500">
                            {param.type}
                          </span>
                          {param.sensitive && <Lock className="h-3 w-3 text-amber-500" />}
                          {param.required && <span className="text-red-400 text-xs">*</span>}
                        </div>
                        {isEditingParams ? (
                          <input
                            type={param.sensitive ? 'password' : param.type === 'number' ? 'number' : 'text'}
                            className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={editedParamDefaults[param.key] ?? param.default_value}
                            onChange={(e) =>
                              setEditedParamDefaults((prev) => ({ ...prev, [param.key]: e.target.value }))
                            }
                            placeholder={`Enter ${param.label.toLowerCase()}`}
                          />
                        ) : (
                          <p className="text-sm text-gray-500">
                            {param.sensitive
                              ? param.default_value ? '••••••••' : '(not set)'
                              : param.default_value || '(not set)'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="rounded-xl border bg-white p-6">
              <h3 className="mb-4 font-semibold text-gray-900">Details</h3>
              <div className="space-y-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Created</span>
                  <span className="text-gray-700">{timeAgo(task.created_at)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Last Run</span>
                  <span className="text-gray-700">{task.completed_at ? timeAgo(task.completed_at) : 'Never'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Total Runs</span>
                  <span className="text-gray-700">{(task.retry_count || 0) + 1}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Duration</span>
                  <span className="text-gray-700">{formatDuration(task.duration_ms)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Cost</span>
                  <span className="text-gray-700">{task.cost_cents ? `$${(task.cost_cents / 100).toFixed(2)}` : '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Engine</span>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                    {task.executor_mode || 'default'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Target Site</span>
                  <span className="flex items-center gap-1.5 text-gray-700">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={getFaviconUrl(task.url)} alt="" className="h-4 w-4" />
                    {getDomain(task.url)}
                  </span>
                </div>

                <hr className="my-1 border-gray-200" />

                <div>
                  <span className="mb-1 block text-gray-500">Goal</span>
                  <p className="text-gray-700">{task.task_description}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Run History Tab */}
      {activeTab === 'history' && (
        <div className="rounded-xl border bg-white p-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-gray-500">
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Started</th>
                <th className="pb-3 font-medium">Duration</th>
                <th className="pb-3 font-medium">Cost</th>
                <th className="pb-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b last:border-0">
                <td className="py-3"><StatusBadge status={task.status} /></td>
                <td className="py-3 text-gray-700">{timeAgo(task.created_at)}</td>
                <td className="py-3 text-gray-700">{formatDuration(task.duration_ms)}</td>
                <td className="py-3 text-gray-700">{task.cost_cents ? `$${(task.cost_cents / 100).toFixed(2)}` : '—'}</td>
                <td className="py-3">
                  <div className="flex items-center gap-3">
                    <Link href={`/runs/${task.task_id}`} className="text-blue-600 hover:text-blue-800">
                      View Run
                    </Link>
                    {task.status === 'failed' && (
                      <button onClick={handleRetry} className="text-blue-600 hover:text-blue-800">
                        Retry
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {task.retry_of_task_id && (
            <p className="mt-4 text-xs text-gray-500">
              This was a retry of a previous run (
              <Link href={`/runs/${task.retry_of_task_id}`} className="text-blue-600 hover:text-blue-800">
                {task.retry_of_task_id.slice(0, 8)}...
              </Link>
              ).
            </p>
          )}

          <p className="mt-4 text-xs text-gray-500">
            Run history will show all executions once multiple runs are supported.
          </p>
        </div>
      )}

      {/* Steps Tab */}
      {activeTab === 'steps' && (
        <div className="rounded-xl border bg-white p-6">
          {steps.length > 0 ? (
            <div className="divide-y">
              {steps.map((step) => {
                let icon;
                if (step.success && step.validator_verdict === 'pass') {
                  icon = <CheckCircle2 className="h-5 w-5 text-green-500" />;
                } else if (step.validator_verdict?.startsWith('fail') || step.failure_class) {
                  icon = <XCircle className="h-5 w-5 text-red-500" />;
                } else {
                  icon = <Circle className="h-5 w-5 text-gray-300" />;
                }

                return (
                  <div key={step.step_number} className="flex items-start gap-4 py-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-medium text-gray-700">
                      {step.step_number}
                    </div>
                    <div className="mt-0.5 shrink-0">{icon}</div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-700">
                        {humanizeAction(step.action_type, step.description)}
                      </p>
                      <p className="text-xs text-gray-500">{timeAgo(step.created_at)}</p>

                      {step.failure_class && (
                        <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">
                          {humanizeFailure(step.failure_class)}
                        </span>
                      )}
                      {step.patch_applied && (
                        <span className="ml-1 mt-1 inline-block rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                          AI repaired
                        </span>
                      )}

                      {(step.har_ref || step.trace_ref || step.video_ref) && (
                        <div className="mt-1 flex gap-3">
                          {step.har_ref && (
                            <a href={step.har_ref} download className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
                              <Download className="h-3.5 w-3.5" /> HAR
                            </a>
                          )}
                          {step.trace_ref && (
                            <a href={step.trace_ref} download className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
                              <Download className="h-3.5 w-3.5" /> Trace
                            </a>
                          )}
                          {step.video_ref && (
                            <a href={step.video_ref} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
                              <ExternalLink className="h-3.5 w-3.5" /> Video
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {step.screenshot_url && (
                      <a href={step.screenshot_url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={step.screenshot_url}
                          alt={`Step ${step.step_number}`}
                          className="h-12 w-12 shrink-0 rounded border object-cover"
                        />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-gray-500">
              No steps recorded. Run this workflow to see step-by-step execution details.
            </p>
          )}
        </div>
      )}

      {/* Run Modal */}
      <RunModal
        workflow={runTarget}
        isOpen={!!runTarget}
        onClose={() => setRunTarget(null)}
      />

      {/* Delete Confirmation Modal */}
      <Modal isOpen={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} title="Delete Workflow">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Remove this workflow from your saved automations? The run history will not be affected.
          </p>
          <div className="flex justify-end gap-3">
            <button
              onClick={() => setShowDeleteConfirm(false)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
