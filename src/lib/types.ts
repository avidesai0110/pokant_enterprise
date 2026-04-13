// Maps to TaskResponse from the Pokant API
export interface TaskResponse {
  task_id: string;
  url: string;                        // the start/target URL
  task_description: string;           // the natural language goal
  status: string;                     // queued | running | completed | failed | cancelled
  success: boolean | null;
  result: Record<string, any> | null;
  error: string | null;
  replay_url: string | null;
  steps: number;                      // step COUNT (not array — fetch steps separately)
  duration_ms: number | null;
  created_at: string;
  completed_at: string | null;
  retry_count: number;
  retry_of_task_id: string | null;
  error_category: string | null;
  cost_cents: number | null;
  total_tokens_in: number | null;
  total_tokens_out: number | null;
  executor_mode: string | null;
  analysis: Record<string, any> | null;
  compiled_workflow: Record<string, any> | null;
  playwright_script: string | null;
  failure_counts: Record<string, number> | null;
  dominant_failure: string | null;
  repair_count: number | null;
  was_repaired: boolean | null;
}

// Maps to StepResponse from the Pokant API
export interface StepResponse {
  step_number: number;
  action_type: string;
  description: string;
  screenshot_url: string | null;
  tokens_in: number | null;
  tokens_out: number | null;
  duration_ms: number | null;
  success: boolean;
  error: string | null;
  created_at: string;
  context: Record<string, any> | null;
  validator_verdict: string | null;
  failure_class: string | null;
  patch_applied: Record<string, any> | null;
  har_ref: string | null;
  trace_ref: string | null;
  video_ref: string | null;
}

// Enterprise-only: user-assigned metadata stored in localStorage
export interface SavedWorkflow {
  task_id: string;
  name: string;
  description: string;
  parameters: WorkflowParameter[];
  saved_at: string;
  folder?: string;
}

export interface WorkflowParameter {
  key: string;
  label: string;
  type: 'string' | 'password' | 'email' | 'url' | 'number' | 'date' | 'select';
  default_value: string;
  required: boolean;
  sensitive: boolean;
  options?: string[];
}

// Combined view model for the UI — merges API data + local metadata
export interface WorkflowCard {
  task_id: string;
  name: string;                       // from SavedWorkflow or derived from task_description
  description: string;                // from SavedWorkflow or empty
  goal: string;                       // task_description
  url: string;                        // target site
  status: string;
  success: boolean | null;
  executor_mode: string | null;
  duration_ms: number | null;
  cost_cents: number | null;
  created_at: string;
  completed_at: string | null;
  has_compiled_workflow: boolean;
  has_playwright_script: boolean;
  parameters: WorkflowParameter[];
  dominant_failure: string | null;
  repair_count: number | null;
  was_repaired: boolean | null;
  is_saved: boolean;
  is_favorite: boolean;
}
