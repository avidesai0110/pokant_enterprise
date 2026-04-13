'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessageSquare, Video, FileDown, Search, ClipboardCheck, Loader2, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';

const SUGGESTION_CHIPS = [
  { label: 'Fill out a form', template: 'Go to [URL] and fill out the form with the following information: ' },
  { label: 'Extract data', template: 'Go to [URL] and extract the following data: ' },
  { label: 'Download files', template: 'Go to [URL], log in, and download all files from ' },
  { label: 'Check a status', template: 'Go to [URL] and check the current status of ' },
  { label: 'Submit an application', template: 'Go to [URL] and submit an application with: ' },
];

const EXAMPLE_TEMPLATES = [
  {
    icon: FileDown,
    title: 'Invoice Download',
    description: 'Download all new invoices from a vendor portal',
    template:
      'Go to the vendor portal, log in with the provided credentials, navigate to the invoices section, filter to the last 30 days, and download all invoices as PDFs.',
  },
  {
    icon: Search,
    title: 'Price Monitoring',
    description: 'Track product prices across competitor websites',
    template:
      'Go to the competitor website, navigate to the product listing page, extract the product name, current price, and availability for each item on the page.',
  },
  {
    icon: ClipboardCheck,
    title: 'Form Submission',
    description: 'Fill out and submit forms automatically',
    template:
      'Go to the application portal, fill out the registration form with the provided information, upload the required documents, and submit the application.',
  },
];

export default function CreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { client, logout } = useAuth();

  const [goal, setGoal] = useState('');
  const [url, setUrl] = useState('');
  const [recordUrl, setRecordUrl] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);

  // Pre-fill from "Edit & Retry" query params
  useEffect(() => {
    const qGoal = searchParams.get('goal');
    const qUrl = searchParams.get('url');
    if (qGoal) setGoal(qGoal);
    if (qUrl) setUrl(qUrl);
  }, [searchParams]);

  const handleChipClick = (template: string) => {
    const filled = url ? template.replace('[URL]', url) : template;
    setGoal(filled);
  };

  const handleCreate = async () => {
    if (!goal.trim() || !url.trim() || !client) return;
    setIsCreating(true);
    setCreateError(null);
    try {
      const response = await client.createTask(goal, url);
      router.push(`/runs/${response.task_id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
        router.replace('/login');
        return;
      }
      setCreateError(err instanceof Error ? err.message : 'Could not connect to server');
      setIsCreating(false);
    }
  };

  const handleRecord = async () => {
    if (!recordUrl.trim() || !client) return;
    setIsRecording(true);
    setRecordError(null);
    try {
      const response = await client.createRecordingSession(recordUrl);
      if (!response.id) {
        throw new Error('Backend did not return a session ID');
      }
      router.push(`/record/${response.id}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        logout();
        router.replace('/login');
        return;
      }
      setRecordError(err instanceof Error ? err.message : 'Could not connect to server');
      setIsRecording(false);
    }
  };

  const handleUseTemplate = (template: string) => {
    setGoal(template);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Create New Automation</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Card 1: Describe */}
        <div className="rounded-xl border border-gray-200 bg-white p-8">
          <MessageSquare className="text-blue-600" size={32} />
          <h2 className="text-xl font-semibold mt-4">Describe Your Task</h2>
          <p className="text-gray-500 mt-1">Tell us what you want to automate in plain English</p>

          <textarea
            rows={4}
            className="mt-4 w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500 outline-none resize-none"
            placeholder="e.g., Go to our vendor portal, download all invoices from the last 30 days"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />

          <label className="block mt-3 text-sm font-medium text-gray-700">Starting URL</label>
          <input
            type="url"
            className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />

          <div className="mt-4 flex flex-wrap gap-2">
            {SUGGESTION_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                className="text-sm bg-blue-50 text-blue-700 px-3 py-1.5 rounded-full cursor-pointer hover:bg-blue-100 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
                onClick={() => handleChipClick(chip.template)}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {createError && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          <button
            type="button"
            className="mt-6 w-full bg-blue-600 text-white py-3 rounded-lg text-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            disabled={isCreating || !goal.trim() || !url.trim()}
            onClick={handleCreate}
          >
            {isCreating ? (
              <>
                <Loader2 className="animate-spin" size={20} />
                Creating...
              </>
            ) : (
              'Create Automation'
            )}
          </button>
        </div>

        {/* Card 2: Record */}
        <div className="rounded-xl border border-gray-200 bg-white p-8">
          <Video className="text-purple-600" size={32} />
          <h2 className="text-xl font-semibold mt-4">Record a Workflow</h2>
          <p className="text-gray-500 mt-1">
            Perform the task once, and we&apos;ll turn it into a reusable automation
          </p>

          <label className="block mt-4 text-sm font-medium text-gray-700">Starting URL</label>
          <input
            type="url"
            className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:border-purple-500 focus:ring-2 focus:ring-purple-500 outline-none"
            placeholder="https://example.com"
            value={recordUrl}
            onChange={(e) => setRecordUrl(e.target.value)}
          />

          {recordError && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{recordError}</span>
            </div>
          )}

          <button
            type="button"
            className="mt-6 w-full bg-purple-600 text-white py-3 rounded-lg text-lg font-medium hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
            disabled={isRecording || !recordUrl.trim()}
            onClick={handleRecord}
          >
            {isRecording ? (
              <>
                <Loader2 className="animate-spin" size={20} />
                Starting...
              </>
            ) : (
              'Start Recording'
            )}
          </button>

          <p className="text-xs text-gray-400 mt-2">
            We&apos;ll open a browser and watch the AI perform the task. You can save the result as a
            reusable workflow.
          </p>
        </div>
      </div>

      {/* Examples Section */}
      <div className="mt-12">
        <h2 className="text-lg font-semibold text-gray-900">Example Automations</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4">
          {EXAMPLE_TEMPLATES.map((example) => (
            <div
              key={example.title}
              className="rounded-xl border border-gray-200 bg-white p-6 hover:shadow-md transition-shadow"
            >
              <example.icon className="text-gray-600" size={24} />
              <h3 className="font-semibold mt-3">{example.title}</h3>
              <p className="text-sm text-gray-500 mt-1">{example.description}</p>
              <button
                type="button"
                className="text-sm text-blue-600 hover:text-blue-800 hover:underline mt-3 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded"
                onClick={() => handleUseTemplate(example.template)}
              >
                Use Template
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
