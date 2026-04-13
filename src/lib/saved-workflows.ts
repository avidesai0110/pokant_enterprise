import { SavedWorkflow } from './types';

const STORAGE_KEY = 'pokant_enterprise_saved_workflows';
const FAVORITES_KEY = 'pokant_enterprise_favorites';
const HIDDEN_KEY = 'pokant_enterprise_hidden';

export function getSavedWorkflows(): SavedWorkflow[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveWorkflow(workflow: SavedWorkflow): void {
  const existing = getSavedWorkflows();
  const idx = existing.findIndex(w => w.task_id === workflow.task_id);
  if (idx >= 0) {
    existing[idx] = workflow;
  } else {
    existing.push(workflow);
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
}

export function getSavedWorkflow(taskId: string): SavedWorkflow | undefined {
  return getSavedWorkflows().find(w => w.task_id === taskId);
}

export function deleteSavedWorkflow(taskId: string): void {
  const existing = getSavedWorkflows().filter(w => w.task_id !== taskId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  removeFavorite(taskId);
  removeHidden(taskId);
}

export function isSaved(taskId: string): boolean {
  return getSavedWorkflows().some(w => w.task_id === taskId);
}

// Favorites

function getFavoriteIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isFavorite(taskId: string): boolean {
  return getFavoriteIds().includes(taskId);
}

export function toggleFavorite(taskId: string): boolean {
  const ids = getFavoriteIds();
  const idx = ids.indexOf(taskId);
  if (idx >= 0) {
    ids.splice(idx, 1);
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
    return false;
  } else {
    ids.push(taskId);
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
    return true;
  }
}

function removeFavorite(taskId: string): void {
  const ids = getFavoriteIds().filter(id => id !== taskId);
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
}

// Hidden from dashboard (deleted from view)

function getHiddenIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function isHidden(taskId: string): boolean {
  return getHiddenIds().includes(taskId);
}

export function hideFromDashboard(taskId: string): void {
  const ids = getHiddenIds();
  if (!ids.includes(taskId)) {
    ids.push(taskId);
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
  }
  removeFavorite(taskId);
}

function removeHidden(taskId: string): void {
  const ids = getHiddenIds().filter(id => id !== taskId);
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
}
