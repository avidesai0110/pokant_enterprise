import Link from 'next/link';
import { Wand2 } from 'lucide-react';

export function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24">
      <Wand2 className="mb-6 h-16 w-16 text-gray-300" />
      <h2 className="text-xl font-semibold text-gray-600">No automations yet</h2>
      <p className="mt-2 text-gray-400">
        Create your first automation by describing what you want to do.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/create"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          Describe a Task
        </Link>
        <Link
          href="/create"
          className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Browse Examples
        </Link>
      </div>
    </div>
  );
}
