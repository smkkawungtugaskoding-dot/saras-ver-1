const GAS_URL_STORAGE_KEY = 'saras_apps_script_url';

let unauthorizedHandler: (() => void) | null = null;

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://script.google.com/') ||
    trimmed.startsWith('https://script.googleusercontent.com/')
  );
}

export function getSavedAppsScriptUrl(): string {
  try {
    const val = window.localStorage.getItem(GAS_URL_STORAGE_KEY) || '';
    return isValidAppsScriptUrl(val) ? val.trim() : '';
  } catch {
    return '';
  }
}

export function setSavedAppsScriptUrl(url: string | null | undefined): void {
  if (!url) return;
  const trimmed = url.trim();
  if (!isValidAppsScriptUrl(trimmed)) return;
  try {
    window.localStorage.setItem(GAS_URL_STORAGE_KEY, trimmed);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const savedGasUrl = getSavedAppsScriptUrl();
  if (savedGasUrl && !headers['X-Apps-Script-Url']) {
    headers['X-Apps-Script-Url'] = savedGasUrl;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401 && token && !url.includes('/api/auth/login')) {
        unauthorizedHandler?.();
      }
      throw new Error(data.error || 'Terjadi kesalahan pada server.');
    }
    return data as T;
  }

  const text = await res.text();
  if (!res.ok) {
    if (res.status === 401 && token && !url.includes('/api/auth/login')) {
      unauthorizedHandler?.();
    }
    throw new Error(text || 'Terjadi kesalahan pada server.');
  }
  return text as unknown as T;
}
