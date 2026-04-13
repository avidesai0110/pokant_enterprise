'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, CheckCircle2, XCircle, Loader2, Circle, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { Modal } from '@/components/shared/modal';
import { TaskResponse, StepResponse } from '@/lib/types';
import { humanizeAction, humanizeFailure, timeAgo, formatDuration } from '@/lib/helpers';
import { saveWorkflow } from '@/lib/saved-workflows';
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

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function RunDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { client, logout } = useAuth();
  const taskId = params.id;

  const [task, setTask] = useState<TaskResponse | null>(null);
  const [steps, setSteps] = useState<StepResponse[]>([]);
  const [isPolling, setIsPolling] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveDescription, setSaveDescription] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const doneRef = useRef(false);
  const pollFailCount = useRef(0);

  // Polling: fetch task + steps every 3s
  useEffect(() => {
    if (!client || !taskId || !isPolling) return;

    let cancelled = false;
    doneRef.current = false;
    pollFailCount.current = 0;

    async function poll() {
      if (cancelled || doneRef.current) return;
      try {
        const [t, s] = await Promise.all([
          client!.getTask(taskId),
          client!.getTaskSteps(taskId),
        ]);
        if (cancelled || doneRef.current) return;
        pollFailCount.current = 0;
        setPollError(null);
        setTask(t);
        setSteps(s);
        if (t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled') {
          doneRef.current = true;
          setIsPolling(false);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          logout();
          router.replace('/login');
          return;
        }
        pollFailCount.current += 1;
        if (pollFailCount.current >= 3) {
          setPollError('Could not connect to server. Retrying...');
        }
      }
    }

    poll();
    const interval = setInterval(poll, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [client, taskId, isPolling, logout, router]);

  // Elapsed timer: tick every 1s while polling
  useEffect(() => {
    if (!isPolling) return;
    const interval = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(interval);
  }, [isPolling]);

  // Derive screenshot card border
  const isSuccess = task?.status === 'completed' && task?.success;
  const isFailed = task?.status === 'failed';
  const isDone = isSuccess || isFailed || task?.status === 'cancelled';
  const lastStep = steps.length > 0 ? steps[steps.length - 1] : null;
  const screenshotUrl = lastStep?.screenshot_url ?? null;
  const currentUrl = lastStep?.context?.url as string | undefined;

  const screenshotBorder = isSuccess
    ? 'border-2 border-green-500'
    : isFailed
      ? 'border-2 border-red-500'
      : 'border';

  async function handleRunAgain() {
    if (!client || !task) return;
    try {
      setActionError(null);
      const newTask = await client.createTask(task.task_description, task.url);
      router.push(`/runs/${newTask.task_id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
        router.replace('/login');
        return;
      }
      setActionError(err instanceof Error ? err.message : 'Failed to create task');
    }
  }

  async function handleLetAiFix() {
    if (!client || !task) return;
    try {
      setActionError(null);
      const augmentedGoal = `Previous attempt failed: ${task.error}. Failure type: ${task.dominant_failure}. Please try a different approach to: ${task.task_description}`;
      const newTask = await client.createTask(augmentedGoal, task.url);
      router.push(`/runs/${newTask.task_id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
        router.replace('/login');
        return;
      }
      setActionError(err instanceof Error ? err.message : 'Failed to create task');
    }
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

  function handleEditRetry() {
    if (!task) return;
    const qs = new URLSearchParams({
      goal: task.task_description,
      url: task.url,
    });
    router.push(`/create?${qs.toString()}`);
  }

  function handleSave() {
    if (!task || !saveName.trim()) return;
    const params = extractParameters(task.task_description, task.compiled_workflow);
    saveWorkflow({
      task_id: task.task_id,
      name: saveName.trim(),
      description: saveDescription.trim(),
      parameters: params,
      saved_at: new Date().toISOString(),
    });
    setShowSaveModal(false);
    router.push(`/workflows/${task.task_id}`);
  }

  const goalText = task?.task_description
    ? task.task_description.length > 80
      ? task.task_description.slice(0, 80) + '...'
      : task.task_description
    : 'Loading...';

  return (
    <div>
      {/* Top bar */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/workflows" className="text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <span className="text-lg font-medium text-gray-900 truncate max-w-lg">{goalText}</span>
        </div>
        <div className="flex items-center gap-3">
          {task && <StatusBadge status={task.status} />}
          <span className="font-mono text-sm text-gray-500">{formatElapsed(elapsed)}</span>
        </div>
      </div>

      {/* Poll error banner */}
      {pollError && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{pollError}</span>
        </div>
      )}

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
        {/* Left: Screenshot */}
        <div className="lg:col-span-3">
          <div className={`overflow-hidden rounded-xl bg-white ${screenshotBorder}`}>
            {screenshotUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={screenshotUrl} alt="Browser screenshot" className="w-full rounded-t-xl" />
                {currentUrl && (
                  <p className="truncate p-4 text-sm text-gray-500">{currentUrl}</p>
                )}
              </>
            ) : isDone ? (
              <div className="flex aspect-video items-center justify-center rounded-t-xl bg-gray-50">
                <span className="text-sm text-gray-500">No screenshot available</span>
              </div>
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center rounded-t-xl bg-gray-100">
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-blue-500" />
                <span className="text-sm font-medium text-gray-700">
                  {task?.executor_mode === 'native' ? 'Recording workflow...' : 'Running automation...'}
                </span>
                <span className="mt-1 text-xs text-gray-500">
                  {elapsed > 10 && steps.length === 0
                    ? 'The browser is working in the background. Screenshots will appear as steps complete.'
                    : 'Starting browser...'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Step progress */}
        <div className="lg:col-span-2">
          <div className="rounded-xl border bg-white p-6">
            <h3 className="mb-4 font-semibold text-gray-900">Progress</h3>
            <div className="space-y-3">
              {steps.length > 0
                ? steps.map((step, i) => {
                    const isLast = i === steps.length - 1;
                    let icon;
                    if (step.success && step.validator_verdict === 'pass') {
                      icon = <CheckCircle2 className="h-5 w-5 text-green-500" />;
                    } else if (step.validator_verdict?.startsWith('fail')) {
                      icon = <XCircle className="h-5 w-5 text-red-500" />;
                    } else if (isLast && task?.status === 'running') {
                      icon = <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
                    } else {
                      icon = <Circle className="h-5 w-5 text-gray-300" />;
                    }

                    return (
                      <div key={step.step_number} className="flex items-start gap-3">
                        <div className="mt-0.5 shrink-0">{icon}</div>
                        <div>
                          <p className="text-sm text-gray-700">{humanizeAction(step.action_type, step.description)}</p>
                          {step.failure_class && (
                            <p className="text-xs text-red-600">{humanizeFailure(step.failure_class)}</p>
                          )}
                          {step.patch_applied && (
                            <p className="text-xs text-green-600">
                              AI repaired: {JSON.stringify(step.patch_applied)}
                            </p>
                          )}
                          <p className="text-xs text-gray-500">{timeAgo(step.created_at)}</p>
                        </div>
                      </div>
                    );
                  })
                : task?.status === 'running' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm text-blue-600">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Waiting for steps...</span>
                      </div>
                      {elapsed > 10 && (
                        <p className="text-xs text-gray-500">
                          {task.executor_mode === 'native'
                            ? 'The AI is recording the workflow. Steps will appear as actions are captured.'
                            : 'The browser is navigating the site. Steps will appear shortly.'}
                        </p>
                      )}
                    </div>
                  )}
            </div>
          </div>
        </div>
      </div>

      {/* Action error */}
      {actionError && (
        <div className="mt-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Success banner */}
      {isSuccess && (
        <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            <span className="font-semibold text-green-800">Automation completed successfully!</span>
          </div>
          <div className="mt-3 flex gap-6 text-sm text-green-700">
            <span>Duration: {formatDuration(task.duration_ms)}</span>
            <span>Steps: {task.steps}</span>
            <span>Cost: {task.cost_cents ? `$${(task.cost_cents / 100).toFixed(2)}` : '—'}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={() => {
                setSaveName(task.task_description.slice(0, 50));
                setSaveDescription('');
                setShowSaveModal(true);
              }}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Save as Workflow
            </button>
            <button
              onClick={handleRunAgain}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Run Again
            </button>
            <Link
              href={`/workflows/${task.task_id}`}
              className="px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              View Details
            </Link>
          </div>
        </div>
      )}

      {/* Failure banner */}
      {isFailed && task && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-6">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5 text-red-600" />
            <span className="font-semibold text-red-800">This automation could not complete.</span>
          </div>
          <p className="mt-2 text-sm text-red-700">
            {humanizeFailure(task.dominant_failure) || task.error || 'An unknown error occurred.'}
          </p>
          {task.was_repaired && (
            <p className="mt-1 text-xs text-red-600">AI attempted repairs but could not resolve the issue.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={handleLetAiFix}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Let AI Fix It
            </button>
            <button
              onClick={handleRetry}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Try Again
            </button>
            <button
              onClick={handleEditRetry}
              className="px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
            >
              Edit & Retry
            </button>
          </div>
        </div>
      )}

      {/* Save Modal */}
      <Modal isOpen={showSaveModal} onClose={() => setShowSaveModal(false)} title="Save as Workflow">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Name your automation</label>
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Description (optional)</label>
            <textarea
              value={saveDescription}
              onChange={(e) => setSaveDescription(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            onClick={handleSave}
            disabled={!saveName.trim()}
            className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Save
          </button>
        </div>
      </Modal>
    </div>
  );
}
