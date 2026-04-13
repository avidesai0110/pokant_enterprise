import { TaskResponse, StepResponse } from './types';

export class EnterpriseApiClient {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  private async request<T = any>(path: string, options: RequestInit = {}): Promise<T> {
    // Use relative URL so requests go through the Next.js rewrite proxy,
    // avoiding CORS issues with the backend.
    const res = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.apiKey,
        ...options.headers,
      },
    });
    if (res.status === 401) {
      throw new Error('UNAUTHORIZED');
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`API error ${res.status}: ${body}`);
    }
    return res.json();
  }

  async validateKey(): Promise<boolean> {
    try {
      await this.request('/api/v1/tasks?limit=1');
      return true;
    } catch (e: any) {
      if (e.message === 'UNAUTHORIZED') return false;
      throw e;
    }
  }

  async listTasks(limit = 50, offset = 0, status?: string): Promise<{ tasks: TaskResponse[]; total: number; has_more: boolean }> {
    let path = `/api/v1/tasks?limit=${limit}&offset=${offset}`;
    if (status) path += `&status=${status}`;
    return this.request(path);
  }

  async getTask(taskId: string): Promise<TaskResponse> {
    return this.request(`/api/v1/tasks/${taskId}`);
  }

  async getTaskSteps(taskId: string): Promise<StepResponse[]> {
    return this.request(`/api/v1/tasks/${taskId}/steps`);
  }

  async createTask(goal: string, startUrl: string, options?: {
    executor_mode?: string;
    timeout_seconds?: number;
    max_cost_cents?: number;
    output_schema?: Record<string, any>;
    credentials?: Record<string, string>;
    session_id?: string;
  }): Promise<TaskResponse> {
    return this.request('/api/v1/tasks', {
      method: 'POST',
      body: JSON.stringify({
        url: startUrl,
        task: goal,
        executor_mode: options?.executor_mode || 'browser_use',
        timeout_seconds: options?.timeout_seconds || 300,
        max_cost_cents: options?.max_cost_cents || 100,
        ...(options?.output_schema && { output_schema: options.output_schema }),
        ...(options?.credentials && { credentials: options.credentials }),
        ...(options?.session_id && { session_id: options.session_id }),
      }),
    });
  }

  async retryTask(taskId: string): Promise<TaskResponse> {
    return this.request(`/api/v1/tasks/${taskId}/retry`, { method: 'POST' });
  }

  async cancelTask(taskId: string): Promise<void> {
    await this.request(`/api/v1/tasks/${taskId}`, { method: 'DELETE' });
  }

  async getReplay(taskId: string): Promise<{ task_id: string; replay_url: string }> {
    return this.request(`/api/v1/tasks/${taskId}/replay`);
  }

  async savePlaywrightScript(taskId: string, script: string): Promise<void> {
    await this.request(`/api/v1/tasks/${taskId}/playwright-script`, {
      method: 'PUT',
      body: JSON.stringify({ script }),
    });
  }

  async listScripts(): Promise<{ scripts: TaskResponse[]; total: number; has_more: boolean }> {
    return this.request('/api/v1/tasks/scripts');
  }

  async createRecordingSession(startUrl: string): Promise<{
    id: string;
    status: string;
    start_url: string;
  }> {
    return this.request('/api/v1/recording/sessions', {
      method: 'POST',
      body: JSON.stringify({ start_url: startUrl }),
    });
  }

  async getRecordingSession(sessionId: string): Promise<{
    id: string;
    status: string;
    compiled_workflow?: Record<string, any>;
    extracted_parameters?: Record<string, any>[];
    error?: string | null;
  }> {
    return this.request(`/api/v1/recording/${sessionId}`);
  }

  async getRecordingActions(sessionId: string, sinceSeq?: number): Promise<{
    actions: any[];
    total: number;
    next_seq: number;
  }> {
    const params = new URLSearchParams();
    if (sinceSeq !== undefined) params.set('since_seq', String(sinceSeq));
    const qs = params.toString();
    return this.request(`/api/v1/recording/${sessionId}/actions${qs ? `?${qs}` : ''}`);
  }

  async getRecordingFrame(sessionId: string): Promise<{ frame: string | null; status: string }> {
    return this.request(`/api/v1/recording/${sessionId}/frame`);
  }

  async postRecordingInput(sessionId: string, event: Record<string, unknown>): Promise<void> {
    await this.request(`/api/v1/recording/${sessionId}/input`, {
      method: 'POST',
      body: JSON.stringify(event),
    });
  }

  async stopRecording(sessionId: string): Promise<{ id: string; status: string }> {
    return this.request(`/api/v1/recording/${sessionId}/stop`, { method: 'POST' });
  }

  async saveRecording(sessionId: string, name: string, options?: {
    run?: boolean;
    parameter_overrides?: Record<string, string>;
  }): Promise<TaskResponse> {
    return this.request(`/api/v1/recording/${sessionId}/save`, {
      method: 'POST',
      body: JSON.stringify({
        name,
        run: options?.run ?? true,
        parameter_overrides: options?.parameter_overrides ?? {},
      }),
    });
  }
}
