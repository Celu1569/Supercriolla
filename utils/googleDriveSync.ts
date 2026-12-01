import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from '../firebase';

export const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

// In-memory cache ONLY (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export interface DriveFileEntry {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export interface GoogleDriveSignInOptions {
  loginHint?: string;
  forceConsent?: boolean;
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'La sesión de Google Drive expiró. Conéctate nuevamente.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export const initGoogleDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  if (!auth) {
    if (onAuthFailure) onAuthFailure(null);
    return () => {};
  }

  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure(user);
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure(null);
    }
  });
};

export const googleDriveSignIn = async (
  options?: GoogleDriveSignInOptions
): Promise<{ user: User; accessToken: string }> => {
  if (!auth) {
    throw new Error('Firebase Auth no está inicializado en este entorno.');
  }

  const provider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));

  const customParams: Record<string, string> = {
    prompt: options?.forceConsent === false ? 'select_account' : 'select_account consent',
  };
  const trimmedHint = options?.loginHint?.trim();
  if (trimmedHint) {
    customParams.login_hint = trimmedHint;
  }
  provider.setCustomParameters(customParams);

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se obtuvo el token de acceso para Google Drive. Inténtalo de nuevo.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearDriveAccessToken = () => {
  cachedAccessToken = null;
};

export const logoutGoogleDrive = async (): Promise<void> => {
  cachedAccessToken = null;
  if (auth) {
    await auth.signOut();
  }
};

/**
 * Extracts a Google Drive File ID from either a raw ID or a Drive/Docs/Sheets share URL.
 */
export const extractDriveFileId = (input: string): string | null => {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // Raw Drive file ID (letters, numbers, underscore, hyphen; typically >= 15 chars)
  if (/^[a-zA-Z0-9_-]{12,}$/.test(trimmed) && !trimmed.includes('http')) {
    return trimmed;
  }

  // URL patterns: /d/<ID>/ or ?id=<ID>
  const pathMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (pathMatch?.[1]) return pathMatch[1];

  const paramMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (paramMatch?.[1]) return paramMatch[1];

  return null;
};

export type DriveFileFilter = 'all' | 'sheets_csv' | 'json' | 'txt';

const escapeDriveQueryTerm = (term: string): string =>
  term.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

/**
 * Lists files from the user's Google Drive matching messaging/data formats or search text.
 */
export const listDriveMessagingFiles = async (
  accessToken: string,
  searchQuery = '',
  filter: DriveFileFilter = 'all'
): Promise<DriveFileEntry[]> => {
  const clauses: string[] = [
    'trashed = false',
    "mimeType != 'application/vnd.google-apps.folder'",
  ];

  const trimmed = searchQuery.trim();
  if (trimmed) {
    const safe = escapeDriveQueryTerm(trimmed);
    clauses.push(`name contains '${safe}'`);
  }

  if (filter === 'sheets_csv') {
    clauses.push(
      "(mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'text/csv' or mimeType = 'application/vnd.ms-excel' or name contains '.csv')"
    );
  } else if (filter === 'json') {
    clauses.push("(mimeType = 'application/json' or name contains '.json')");
  } else if (filter === 'txt') {
    clauses.push(
      "(mimeType = 'text/plain' or mimeType = 'application/vnd.google-apps.document' or name contains '.txt')"
    );
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '30',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Error al listar archivos de Google Drive (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  return Array.isArray(data.files) ? (data.files as DriveFileEntry[]) : [];
};

export const fetchDriveFileMetadata = async (
  accessToken: string,
  fileId: string
): Promise<DriveFileEntry> => {
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,modifiedTime,size,webViewLink',
    supportsAllDrives: 'true',
  });

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`No se encontró el archivo en Google Drive (${res.status}): ${errText.slice(0, 180)}`);
  }

  return (await res.json()) as DriveFileEntry;
};

/**
 * Downloads or exports the text content of a Google Drive messaging data file.
 * Supports Google Sheets (exported as CSV), Google Docs (exported as plain text),
 * and direct files (.json, .csv, .txt).
 */
export const readDriveFileContent = async (
  accessToken: string,
  file: Pick<DriveFileEntry, 'id' | 'name' | 'mimeType'>
): Promise<string> => {
  let url: string;

  if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/csv`;
  } else if (file.mimeType === 'application/vnd.google-apps.document') {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`;
  } else {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`No se pudo leer el archivo "${file.name}" (${res.status}): ${errText.slice(0, 200)}`);
  }

  return await res.text();
};
