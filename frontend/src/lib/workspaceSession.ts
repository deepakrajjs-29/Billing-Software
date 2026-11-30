const STORAGE_KEY = 'billingg_workspace_operator';
export const OPERATOR_CHANGED_EVENT = 'billingg:operator-changed';

export function getWorkspaceOperator(): string | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    return trimmed ? trimmed : null;
  } catch {
    return null;
  }
}

export function setWorkspaceOperator(name: string): string {
  const cleaned = name.trim().slice(0, 100);
  if (!cleaned) {
    throw new Error('Operator name cannot be empty.');
  }
  window.sessionStorage.setItem(STORAGE_KEY, cleaned);
  window.dispatchEvent(new Event(OPERATOR_CHANGED_EVENT));
  return cleaned;
}

export function clearWorkspaceOperator(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(OPERATOR_CHANGED_EVENT));
}
