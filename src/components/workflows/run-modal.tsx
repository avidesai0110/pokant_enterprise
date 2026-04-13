'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/shared/modal';
import { WorkflowCard, WorkflowParameter } from '@/lib/types';
import { useAuth } from '@/contexts/auth-context';

interface RunModalProps {
  workflow: WorkflowCard | null;
  isOpen: boolean;
  onClose: () => void;
}

export function RunModal({ workflow, isOpen, onClose }: RunModalProps) {
  const { client, logout } = useAuth();
  const router = useRouter();
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset param values when workflow changes
  useEffect(() => {
    if (workflow) {
      const defaults: Record<string, string> = {};
      for (const p of workflow.parameters) {
        defaults[p.key] = p.default_value;
      }
      setParamValues(defaults);
      setError(null);
    }
  }, [workflow]);

  if (!workflow) return null;

  const hasParams = workflow.parameters.length > 0;

  function updateParam(key: string, value: string) {
    setParamValues((prev) => ({ ...prev, [key]: value }));
  }

  async function handleRun() {
    if (!client) return;

    // Validate required params
    for (const param of workflow!.parameters) {
      if (param.required && !paramValues[param.key]?.trim()) {
        setError(`${param.label} is required`);
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);
    try {
      // Separate sensitive values into credentials, others substitute into goal
      const credentials: Record<string, string> = {};
      let goal = workflow!.goal;

      for (const param of workflow!.parameters) {
        const value = paramValues[param.key] || param.default_value;
        if (param.sensitive) {
          credentials[param.key] = value;
        }
        // Substitute {{key}} in goal text
        goal = goal.replace(new RegExp(`\\{\\{${param.key}\\}\\}`, 'g'), param.sensitive ? `[provided ${param.label}]` : value);
      }

      const response = await client.createTask(goal, workflow!.url, {
        credentials: Object.keys(credentials).length > 0 ? credentials : undefined,
      });
      onClose();
      router.push(`/runs/${response.task_id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        onClose();
        logout();
        router.replace('/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not connect to server');
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Run ${workflow.name}?`}>
      <div className="space-y-4">
        {hasParams ? (
          <>
            <p className="text-xs text-gray-500">
              Fill in the inputs for this automation before running.
            </p>
            {workflow.parameters.map((param: WorkflowParameter) => (
              <div key={param.key}>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  {param.label}
                  {param.required && <span className="text-red-500"> *</span>}
                </label>
                {param.type === 'select' ? (
                  <select
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={paramValues[param.key] ?? param.default_value}
                    onChange={(e) => updateParam(param.key, e.target.value)}
                  >
                    {param.options?.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={param.sensitive ? 'password' : param.type === 'number' ? 'number' : 'text'}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={param.default_value || `Enter ${param.label.toLowerCase()}`}
                    value={paramValues[param.key] ?? ''}
                    onChange={(e) => updateParam(param.key, e.target.value)}
                  />
                )}
              </div>
            ))}
          </>
        ) : (
          <p className="text-sm text-gray-600">
            This will create a new run of this automation.
          </p>
        )}

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Target URL</label>
          <input
            type="text"
            className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600"
            value={workflow.url}
            readOnly
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Cancel
          </button>
          <button
            onClick={handleRun}
            disabled={isSubmitting}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            {isSubmitting ? 'Starting...' : 'Run Now'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
