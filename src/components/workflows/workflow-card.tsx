'use client';

import Link from 'next/link';
import { Clock, Star, Trash2 } from 'lucide-react';
import { WorkflowCard as WorkflowCardType } from '@/lib/types';
import { getFaviconUrl, getDomain, timeAgo, humanizeFailure } from '@/lib/helpers';

interface WorkflowCardProps {
  workflow: WorkflowCardType;
  onRun: () => void;
  onToggleFavorite: (taskId: string) => void;
  onDelete: (taskId: string) => void;
}

function statusDotClass(status: string, success: boolean | null): string {
  if (status === 'completed' && success) return 'bg-green-500';
  if (status === 'failed') return 'bg-red-500';
  if (status === 'running') return 'bg-blue-500 animate-pulse';
  if (status === 'queued') return 'bg-amber-500';
  return 'bg-gray-400';
}

export function WorkflowCard({ workflow, onRun, onToggleFavorite, onDelete }: WorkflowCardProps) {
  const favicon = getFaviconUrl(workflow.url);
  const domain = getDomain(workflow.url);

  return (
    <div className="rounded-xl border border-gray-200 bg-white transition hover:shadow-lg">
      {/* Top */}
      <div className="p-5">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(workflow.status, workflow.success)}`}
          />
          <Link
            href={`/workflows/${workflow.task_id}`}
            className="truncate text-lg font-semibold text-gray-900 hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
          >
            {workflow.name}
          </Link>
        </div>
        {workflow.goal && (
          <p className="mt-1 line-clamp-2 text-sm text-gray-500">{workflow.goal}</p>
        )}
      </div>

      {/* Middle */}
      <div className="space-y-1.5 px-5 pb-3">
        {domain && (
          <div className="flex items-center gap-2">
            {favicon && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={favicon} alt="" width={16} height={16} className="h-4 w-4" />
            )}
            <span className="text-sm text-gray-500">{domain}</span>
          </div>
        )}
        <div className="flex items-center gap-1.5 text-sm text-gray-500">
          <Clock className="h-3.5 w-3.5" />
          <span>
            {workflow.completed_at
              ? `Last run: ${timeAgo(workflow.completed_at)}`
              : timeAgo(workflow.created_at)}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {workflow.was_repaired && (
            <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
              AI-repaired
            </span>
          )}
          {workflow.dominant_failure && (
            <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
              {humanizeFailure(workflow.dominant_failure)}
            </span>
          )}
        </div>
      </div>

      {/* Bottom */}
      <div className="flex items-center gap-2 border-t border-gray-100 px-5 pb-5 pt-3">
        <button
          onClick={onRun}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        >
          Run
        </button>
        <Link
          href={`/workflows/${workflow.task_id}`}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          View
        </Link>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => onToggleFavorite(workflow.task_id)}
            className="rounded p-1.5 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            title={workflow.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <Star
              className={`h-5 w-5 ${workflow.is_favorite ? 'fill-amber-400 text-amber-400' : 'text-gray-400 hover:text-amber-400'}`}
            />
          </button>
          <button
            onClick={() => onDelete(workflow.task_id)}
            className="rounded p-1.5 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500"
            title="Remove from dashboard"
          >
            <Trash2 className="h-4 w-4 text-gray-400 hover:text-red-500" />
          </button>
        </div>
      </div>
    </div>
  );
}
