// Map failure_class to human-readable text
export function humanizeFailure(failure_class: string | null): string {
  if (!failure_class) return '';
  const map: Record<string, string> = {
    element_not_found: 'Could not find the target element',
    element_not_clickable: 'Element was not clickable',
    element_obscured: 'Element was hidden behind another element',
    unexpected_modal: 'A popup or dialog appeared',
    navigation_loop: 'Got stuck in a navigation loop',
    auth_required: 'Login was required',
    session_expired: 'Session expired',
    captcha_challenge: 'CAPTCHA was encountered',
    anti_bot_blocked: 'Blocked by anti-bot protection',
    network_timeout: 'Network request timed out',
    goal_not_met: 'Could not achieve the goal',
    false_success: 'Appeared to succeed but did not',
    stuck: 'Agent got stuck',
    policy_violation: 'Action blocked by policy',
  };
  return map[failure_class] || failure_class.replace(/_/g, ' ');
}

// Map action_type to human-readable step description
export function humanizeAction(action_type: string, description?: string): string {
  if (description) return description;
  const map: Record<string, string> = {
    navigate: 'Navigating to page',
    goto: 'Opening page',
    click: 'Clicking element',
    type: 'Typing text',
    fill: 'Filling in field',
    scroll: 'Scrolling page',
    wait: 'Waiting for page',
    extract: 'Extracting information',
    screenshot: 'Taking screenshot',
    done: 'Completed',
    select_option: 'Selecting option',
    go_back: 'Going back',
    key_press: 'Pressing key',
  };
  return map[action_type] || action_type.replace(/_/g, ' ');
}

// Relative time
export function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

// Format duration
export function formatDuration(ms: number | null): string {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

// Extract domain from URL for favicon
export function getDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function getFaviconUrl(url: string): string {
  const domain = getDomain(url);
  return domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=32` : '';
}
