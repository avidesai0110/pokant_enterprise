import { WorkflowParameter } from './types';

/**
 * Extract likely parameters from a task description and compiled workflow.
 * Looks for:
 * 1. {{placeholder}} template variables in compiled steps
 * 2. Common credential/input patterns in the goal text
 */
export function extractParameters(
  goalText: string,
  compiledWorkflow?: Record<string, any> | null,
): WorkflowParameter[] {
  const params: Map<string, WorkflowParameter> = new Map();

  // 1. Extract {{placeholder}} from compiled workflow steps
  if (compiledWorkflow?.steps) {
    for (const step of compiledWorkflow.steps) {
      for (const field of ['fill_value_template', 'value', 'intent', 'description']) {
        const val = step[field] as string | undefined;
        if (!val) continue;
        const matches = val.matchAll(/\{\{(.*?)\}\}/g);
        for (const match of matches) {
          const key = match[1].trim();
          if (!params.has(key)) {
            params.set(key, {
              key,
              label: humanizeKey(key),
              type: inferType(key),
              default_value: '',
              required: true,
              sensitive: isSensitive(key),
            });
          }
        }
      }
    }
  }

  // 2. Extract from compiled_workflow.parameters if present
  if (compiledWorkflow?.parameters && typeof compiledWorkflow.parameters === 'object') {
    for (const [key, value] of Object.entries(compiledWorkflow.parameters)) {
      if (!params.has(key)) {
        params.set(key, {
          key,
          label: humanizeKey(key),
          type: inferType(key),
          default_value: typeof value === 'string' ? value : '',
          required: true,
          sensitive: isSensitive(key),
        });
      }
    }
  }

  // 3. Detect common patterns in goal text
  const goalPatterns = [
    { pattern: /log\s*in|sign\s*in|credentials|login/i, params: ['username', 'password'] },
    { pattern: /email\s*(?:address)?/i, params: ['email'] },
    { pattern: /api\s*key/i, params: ['api_key'] },
  ];

  for (const { pattern, params: keys } of goalPatterns) {
    if (pattern.test(goalText)) {
      for (const key of keys) {
        if (!params.has(key)) {
          params.set(key, {
            key,
            label: humanizeKey(key),
            type: inferType(key),
            default_value: '',
            required: true,
            sensitive: isSensitive(key),
          });
        }
      }
    }
  }

  return Array.from(params.values());
}

function humanizeKey(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function inferType(key: string): WorkflowParameter['type'] {
  const lower = key.toLowerCase();
  if (lower.includes('password') || lower.includes('secret') || lower.includes('token')) return 'password';
  if (lower.includes('email')) return 'email';
  if (lower.includes('url') || lower.includes('website') || lower.includes('link')) return 'url';
  if (lower.includes('date')) return 'date';
  if (lower.includes('amount') || lower.includes('count') || lower.includes('number') || lower.includes('quantity') || lower.includes('price')) return 'number';
  return 'string';
}

function isSensitive(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.includes('password') || lower.includes('secret') || lower.includes('token') || lower.includes('api_key') || lower.includes('apikey');
}
