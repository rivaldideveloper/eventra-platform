// Requests use the Vite same-origin proxy configured in vite.config.ts.
const API_BASE = '/api/v1';

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  roles: string[];
};

type AuthResponse = {
  success: boolean;
  message?: string;
  data?: { user: AuthUser; token?: string };
};

async function readAuthResponse(response: Response, fallbackMessage: string) {
  let result: AuthResponse;
  try {
    result = await response.json() as AuthResponse;
  } catch {
    throw new Error(`${fallbackMessage} Server mengirim respons yang bukan JSON (HTTP ${response.status}).`);
  }
  if (!response.ok || !result.success || !result.data?.user) {
    throw new Error(result.message || `${fallbackMessage} (HTTP ${response.status}).`);
  }
  return result;
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const result = await readAuthResponse(response, 'Login gagal.');
  if (!result.data?.token) throw new Error('Token login tidak ditemukan pada respons server.');
  localStorage.setItem('eventra_token', result.data.token);
  localStorage.setItem('eventra_user', JSON.stringify(result.data.user));
  return result.data.user;
}

export async function register(name: string, email: string, password: string): Promise<AuthUser> {
  const response = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  const result = await readAuthResponse(response, 'Registrasi gagal.');
  if (!result.data?.token) throw new Error('Token registrasi tidak ditemukan pada respons server.');
  localStorage.setItem('eventra_token', result.data.token);
  localStorage.setItem('eventra_user', JSON.stringify(result.data.user));
  return result.data.user;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const token = localStorage.getItem('eventra_token');
  if (!token) throw new Error('Sesi login tidak ditemukan.');

  const response = await fetch(`${API_BASE}/auth/me`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const result = await readAuthResponse(response, 'Sesi login tidak valid. Silakan masuk kembali.');
  localStorage.setItem('eventra_user', JSON.stringify(result.data!.user));
  return result.data!.user;
}

export function logoutLocal() {
  const token = localStorage.getItem('eventra_token');
  localStorage.removeItem('eventra_token');
  localStorage.removeItem('eventra_user');
  if (token) {
    void fetch(`${API_BASE}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {
      // Sesi lokal sudah dihapus; kegagalan jaringan tidak membatalkan logout lokal.
    });
  }
}

export function getStoredUser(): AuthUser | null {
  const value = localStorage.getItem('eventra_user');
  if (!value) return null;
  try { return JSON.parse(value) as AuthUser; } catch { return null; }
}
