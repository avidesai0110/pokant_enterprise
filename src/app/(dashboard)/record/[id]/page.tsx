'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { MousePointer, Type, ArrowUpDown, Globe, X, Save, Play, Loader2, AlertTriangle, Lock } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';

interface RecordedAction {
  seq: number;
  type: string;
  target_label?: string;
  value?: string;
  url?: string;
  sensitive?: boolean;
  timestamp: string;
}

interface CompiledStep {
  description: string;
}

interface CompiledParameter {
  key: string;
  label: string;
  type: string;
  default_value: string;
  sensitive?: boolean;
}

interface CompiledWorkflow {
  steps?: CompiledStep[];
  parameters?: CompiledParameter[];
}

function actionIcon(type: string) {
  switch (type) {
    case 'click':
      return <MousePointer className="h-4 w-4 text-blue-500" />;
    case 'fill':
      return <Type className="h-4 w-4 text-green-500" />;
    case 'scroll':
      return <ArrowUpDown className="h-4 w-4 text-orange-500" />;
    case 'navigate':
      return <Globe className="h-4 w-4 text-purple-500" />;
    default:
      return <MousePointer className="h-4 w-4 text-gray-400" />;
  }
}

function actionDescription(action: RecordedAction): string {
  switch (action.type) {
    case 'click':
      return `Clicked ${action.target_label || 'element'}`;
    case 'fill': {
      const display = action.sensitive ? '********' : (action.value && action.value.length > 0 ? action.value : '...');
      return `Filled ${action.target_label || 'field'} with "${display}"`;
    }
    case 'select':
      return `Selected "${action.value || ''}" in ${action.target_label || 'dropdown'}`;
    case 'navigate':
      return `Navigated to ${action.url || 'page'}`;
    default:
      return action.type;
  }
}

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function isSensitiveParam(param: CompiledParameter): boolean {
  if (param.sensitive) return true;
  const lower = param.key.toLowerCase();
  return lower.includes('password') || lower.includes('secret') || lower.includes('token') || lower.includes('api_key');
}

function paramInputType(param: CompiledParameter): string {
  if (isSensitiveParam(param)) return 'password';
  const t = param.type?.toLowerCase();
  if (t === 'email') return 'email';
  if (t === 'url') return 'url';
  if (t === 'number') return 'number';
  if (t === 'password') return 'password';
  return 'text';
}

export default function RecordPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = params.id as string;
  const { client, logout } = useAuth();

  const isValidSession = sessionId && sessionId !== 'undefined';

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const actionsEndRef = useRef<HTMLDivElement>(null);
  const lastSeqRef = useRef<number>(0);
  const cancelledRef = useRef(false);
  const framePollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [hasReceivedFrame, setHasReceivedFrame] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<string>('created');
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [actions, setActions] = useState<RecordedAction[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [isRecording, setIsRecording] = useState(true);
  const [isStopping, setIsStopping] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [compilationError, setCompilationError] = useState<string | null>(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [compiledWorkflow, setCompiledWorkflow] = useState<CompiledWorkflow | null>(null);
  const [saveName, setSaveName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savingMode, setSavingMode] = useState<'save' | 'run' | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (framePollRef.current) clearInterval(framePollRef.current);
    };
  }, []);

  // Timer
  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(interval);
  }, [isRecording]);

  // Auto-scroll actions
  useEffect(() => {
    actionsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [actions]);

  // Poll session status (to know when the worker has started the browser)
  useEffect(() => {
    if (!client || !isValidSession || !isRecording) return;

    const poll = async () => {
      try {
        const session = await client.getRecordingSession(sessionId);
        if (cancelledRef.current) return;
        setSessionStatus(session.status);

        if (session.error) {
          setSessionError(session.error);
          setIsRecording(false);
          return;
        }

        // If the backend already compiled/completed (e.g. worker finished),
        // transition the UI to the save modal automatically.
        if (session.status === 'completed' && session.compiled_workflow) {
          const workflow = session.compiled_workflow as CompiledWorkflow;
          setCompiledWorkflow(workflow);
          const wfParams = workflow.parameters || [];
          const defaults: Record<string, string> = {};
          for (const p of wfParams) {
            if (!isSensitiveParam(p) && p.default_value) {
              defaults[p.key] = p.default_value;
            }
          }
          setParamValues(defaults);
          setIsRecording(false);
          setShowSaveModal(true);
          return;
        }

        if (session.status === 'failed') {
          setSessionError(session.error || 'Recording failed');
          setIsRecording(false);
          return;
        }

        if (session.status === 'compiling') {
          setIsRecording(false);
          setIsCompiling(true);
          return;
        }
      } catch {
        // non-fatal
      }
    };

    poll();
    const interval = setInterval(poll, 2000);
    return () => clearInterval(interval);
  }, [client, sessionId, isValidSession, isRecording]);

  // Poll for compilation completion
  useEffect(() => {
    if (!client || !isValidSession || !isCompiling) return;

    const poll = async () => {
      try {
        const session = await client.getRecordingSession(sessionId);
        if (cancelledRef.current) return;
        if (session.status === 'completed' && session.compiled_workflow) {
          const workflow = session.compiled_workflow as CompiledWorkflow;
          setCompiledWorkflow(workflow);
          const wfParams = workflow.parameters || [];
          const defaults: Record<string, string> = {};
          for (const p of wfParams) {
            if (!isSensitiveParam(p) && p.default_value) {
              defaults[p.key] = p.default_value;
            }
          }
          setParamValues(defaults);
          setIsCompiling(false);
          setShowSaveModal(true);
        } else if (session.status === 'failed') {
          setIsCompiling(false);
          setCompilationError(session.error || 'Compilation failed');
        }
      } catch {
        // retry
      }
    };

    const interval = setInterval(poll, 2000);
    return () => clearInterval(interval);
  }, [client, sessionId, isValidSession, isCompiling]);

  // Poll frames via HTTP — works through any proxy/CDN unlike WebSocket
  useEffect(() => {
    if (!client || !isValidSession || !isRecording) return;

    const poll = async () => {
      if (cancelledRef.current) return;
      try {
        const result = await client.getRecordingFrame(sessionId);
        if (cancelledRef.current) return;
        if (result.frame) {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const img = new Image();
          img.onload = () => {
            if (cancelledRef.current) return;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          };
          img.src = 'data:image/jpeg;base64,' + result.frame;
          if (!hasReceivedFrame) setHasReceivedFrame(true);
        }
      } catch {
        // non-fatal
      }
    };

    poll();
    const interval = setInterval(poll, 150);
    framePollRef.current = interval;
    return () => clearInterval(interval);
  }, [client, sessionId, isValidSession, isRecording, hasReceivedFrame]);

  // Poll for captured actions
  useEffect(() => {
    if (!client || !isValidSession || !isRecording) return;

    const poll = async () => {
      try {
        const result = await client.getRecordingActions(sessionId, lastSeqRef.current);
        if (cancelledRef.current) return;
        if (result.actions.length > 0) {
          setActions((prev) => [...prev, ...result.actions]);
          lastSeqRef.current = result.next_seq;
        }
      } catch {
        // Polling errors are non-fatal
      }
    };

    const interval = setInterval(poll, 2000);
    return () => clearInterval(interval);
  }, [client, sessionId, isValidSession, isRecording]);

  // Canvas input handlers — coordinates scale to backend's 1280x720 viewport
  const getScaledCoords = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }, []);

  // Send input via HTTP POST (fire-and-forget, proxy-safe)
  const sendInput = useCallback((data: Record<string, unknown>) => {
    if (!client) return;
    client.postRecordingInput(sessionId, data).catch(() => {});
  }, [client, sessionId]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getScaledCoords(e);
    sendInput({ type: 'click', x, y, button: 'left', clickCount: 1 });
  }, [getScaledCoords, sendInput]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getScaledCoords(e);
    sendInput({ type: 'mousemove', x, y });
  }, [getScaledCoords, sendInput]);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = getScaledCoords(e);
    sendInput({ type: 'scroll', x, y, deltaX: e.deltaX, deltaY: e.deltaY });
  }, [getScaledCoords, sendInput]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    sendInput({
      type: 'keydown',
      key: e.key,
      code: e.code,
      text: e.key.length === 1 ? e.key : '',
      altKey: e.altKey,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      shiftKey: e.shiftKey,
    });
  }, [sendInput]);

  const handleKeyUp = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    sendInput({
      type: 'keyup',
      key: e.key,
      code: e.code,
      altKey: e.altKey,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      shiftKey: e.shiftKey,
    });
  }, [sendInput]);

  // Auto-focus canvas on mount
  useEffect(() => {
    canvasRef.current?.focus();
  }, []);

  const handleStopRecording = async () => {
    if (!client) return;
    setIsStopping(true);
    setCompilationError(null);
    try {
      await client.stopRecording(sessionId);
      if (framePollRef.current) clearInterval(framePollRef.current);
      setIsRecording(false);
      setIsStopping(false);
      setIsCompiling(true);
      // The compiling→completed transition is handled by the compilation poll effect
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
        router.replace('/login');
        return;
      }
      setIsStopping(false);
      setCompilationError(err instanceof Error ? err.message : 'Failed to stop recording');
    }
  };

  const handleSave = async (run: boolean) => {
    if (!client || !saveName.trim()) return;
    setIsSaving(true);
    setSavingMode(run ? 'run' : 'save');
    setSaveError(null);
    try {
      const result = await client.saveRecording(sessionId, saveName, {
        run,
        parameter_overrides: paramValues,
      });
      router.push(`/workflows/${result.task_id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
        router.replace('/login');
        return;
      }
      setSaveError(err instanceof Error ? err.message : 'Failed to save workflow');
      setIsSaving(false);
      setSavingMode(null);
    }
  };

  const handleDiscard = () => {
    router.push('/create');
  };

  return (
    <div className="h-full flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between bg-white border-b px-6 py-3">
        <div className="flex items-center gap-3">
          {isRecording && (
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
            </span>
          )}
          <span className="font-medium text-gray-900">
            {isRecording ? 'Recording' : isCompiling ? 'Compiling workflow...' : 'Recording stopped'}
          </span>
        </div>
        <span className="font-mono text-lg text-gray-600">{formatElapsed(elapsed)}</span>
        <button
          type="button"
          onClick={handleStopRecording}
          disabled={!isRecording || isStopping}
          className="bg-red-600 text-white rounded-lg px-6 py-2 text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {isStopping || isCompiling ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {isCompiling ? 'Compiling...' : 'Stopping...'}
            </>
          ) : (
            'Stop Recording'
          )}
        </button>
      </div>

      {/* Compilation error */}
      {compilationError && (
        <div className="mx-6 mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{compilationError}</span>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex gap-4 p-4 min-h-0">
        {/* Canvas */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="relative" style={{ aspectRatio: '16/9', maxHeight: 'calc(100vh - 120px)' }}>
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              tabIndex={0}
              className="w-full h-full border rounded-xl shadow-lg cursor-pointer outline-none bg-gray-900"
              onClick={handleClick}
              onMouseMove={handleMouseMove}
              onWheel={handleWheel}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
            />
            {/* Loading overlay — shown until first frame arrives */}
            {!hasReceivedFrame && isRecording && !sessionError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-gray-900/90 pointer-events-none">
                <Loader2 className="h-8 w-8 animate-spin text-white mb-3" />
                <p className="text-white text-sm font-medium">
                  {sessionStatus === 'created'
                    ? 'Starting browser...'
                    : sessionStatus === 'recording'
                      ? 'Waiting for first frame...'
                      : `Status: ${sessionStatus}`}
                </p>
                <p className="text-gray-400 text-xs mt-1">
                  {sessionStatus === 'created'
                    ? 'The worker is launching a browser and navigating to your URL'
                    : 'The browser is running — frames should appear shortly'}
                </p>
              </div>
            )}
            {sessionError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-gray-900/90 pointer-events-none">
                <AlertTriangle className="h-8 w-8 text-red-400 mb-3" />
                <p className="text-white text-sm font-medium">Recording failed</p>
                <p className="text-red-300 text-xs mt-1 max-w-md text-center">{sessionError}</p>
              </div>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm">
            <span
              className={`inline-block h-2 w-2 rounded-full ${hasReceivedFrame ? 'bg-green-500' : 'bg-yellow-500'}`}
            />
            <span className="text-gray-500">
              {hasReceivedFrame ? 'Stream active' : 'Waiting for frames...'}
            </span>
            <span className="text-gray-300">|</span>
            <span className="text-gray-500">
              Worker: {sessionStatus}
            </span>
          </div>
        </div>

        {/* Actions sidebar */}
        <div className="w-72 shrink-0 rounded-xl border border-gray-200 bg-white p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900">Captured Actions</h3>
            <span className="bg-gray-100 text-gray-600 text-xs font-medium px-2 py-1 rounded-full">
              {actions.length}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2">
            {actions.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-8">
                Actions will appear here as you interact with the page
              </p>
            )}
            {actions.map((action, i) => (
              <div key={action.seq ?? i} className="flex items-start gap-2 p-2 rounded-lg bg-gray-50">
                <div className="mt-0.5">{actionIcon(action.type)}</div>
                <div className="min-w-0">
                  <p className="text-sm text-gray-800 break-words">{actionDescription(action)}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(action.timestamp).toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))}
            <div ref={actionsEndRef} />
          </div>
        </div>
      </div>

      {/* Save Modal */}
      {showSaveModal && compiledWorkflow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900">Your Workflow is Ready!</h2>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Steps */}
              {compiledWorkflow.steps && compiledWorkflow.steps.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">Steps</h3>
                  <ol className="space-y-1">
                    {compiledWorkflow.steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-100 text-blue-700 text-xs flex items-center justify-center font-medium">
                          {i + 1}
                        </span>
                        <span className="text-gray-700">{step.description}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Parameter override form */}
              {compiledWorkflow.parameters && compiledWorkflow.parameters.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">Parameters</h3>
                  <div className="space-y-3">
                    {compiledWorkflow.parameters.map((param) => (
                      <div key={param.key}>
                        <label className="flex items-center gap-1.5 mb-1">
                          <span className="text-sm font-medium text-gray-700">{param.label}</span>
                          {isSensitiveParam(param) && <Lock className="h-3 w-3 text-amber-500" />}
                          <span className="text-[10px] text-gray-400">({param.type})</span>
                        </label>
                        <input
                          type={paramInputType(param)}
                          value={paramValues[param.key] ?? ''}
                          onChange={(e) =>
                            setParamValues((prev) => ({ ...prev, [param.key]: e.target.value }))
                          }
                          placeholder={isSensitiveParam(param) ? `Enter ${param.label.toLowerCase()}` : (param.default_value || `Enter ${param.label.toLowerCase()}`)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Name */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name your automation
                </label>
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="e.g., Download monthly invoices"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Save error */}
              {saveError && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* Save + Save & Run buttons */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  disabled={isSaving || !saveName.trim()}
                  className="flex-1 rounded-lg border border-gray-300 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSaving && savingMode === 'save' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={isSaving || !saveName.trim()}
                  className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSaving && savingMode === 'run' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving & Running...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      Save & Run
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  disabled={isSaving}
                  className="px-4 py-2.5 text-sm font-medium text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
