import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderSearch,
  Link2,
  Loader2,
  LogOut,
  MessageCircle,
  Music2,
  Phone,
  RefreshCw,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import {
  WhatsAppDriveSyncSummary,
  WhatsAppSyncedMessage,
} from '../types';
import {
  DriveAuthExpiredError,
  DriveFileEntry,
  DriveFileFilter,
  extractDriveFileId,
  fetchDriveFileMetadata,
  getDriveAccessToken,
  googleDriveSignIn,
  initGoogleDriveAuth,
  listDriveMessagingFiles,
  logoutGoogleDrive,
  readDriveFileContent,
} from '../utils/googleDriveSync';
import { parseWhatsAppMessagingFile } from '../utils/whatsappMessagingParser';
import {
  loadWhatsAppSyncSummaryFromFirestore,
  saveWhatsAppSyncToFirestore,
  syncWhatsAppContactsToOyentes,
} from '../utils/listenerAnalytics';

interface WhatsAppDriveSyncCardProps {
  onSynced?: () => void;
}

const formatDriveDate = (iso?: string) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

const getFormatBadgeLabel = (fmt?: string) => {
  if (fmt === 'csv') return 'Hoja / CSV';
  if (fmt === 'json') return 'JSON';
  if (fmt === 'whatsapp-txt') return 'Chat TXT WhatsApp';
  return 'Archivo';
};

export const WhatsAppDriveSyncCard: React.FC<WhatsAppDriveSyncCardProps> = ({ onSynced }) => {
  const { config, updateConfig } = useConfig();

  const [needsAuth, setNeedsAuth] = useState(true);
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [savedSummary, setSavedSummary] = useState<WhatsAppDriveSyncSummary | null>(null);
  const [allParsedMessages, setAllParsedMessages] = useState<WhatsAppSyncedMessage[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(true);

  const [driveFiles, setDriveFiles] = useState<DriveFileEntry[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [showFileBrowser, setShowFileBrowser] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [fileFilter, setFileFilter] = useState<DriveFileFilter>('all');
  const [manualFileInput, setManualFileInput] = useState('');

  const [syncing, setSyncing] = useState(false);
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [messageFilter, setMessageFilter] = useState('');
  const [onlySongRequests, setOnlySongRequests] = useState(false);

  const [accountSelectMode, setAccountSelectMode] = useState<'chooser' | 'specific'>('chooser');
  const [targetAccountEmail, setTargetAccountEmail] = useState(
    config.whatsappDriveSync?.preferredEmail || ''
  );

  const linkedFileId = config.whatsappDriveSync?.fileId || savedSummary?.fileId || '';
  const linkedFileName = config.whatsappDriveSync?.fileName || savedSummary?.fileName || '';
  const linkedMimeType = config.whatsappDriveSync?.mimeType || savedSummary?.mimeType || '';

  useEffect(() => {
    if (config.whatsappDriveSync?.preferredEmail && !targetAccountEmail) {
      setTargetAccountEmail(config.whatsappDriveSync.preferredEmail);
    }
  }, [config.whatsappDriveSync?.preferredEmail]);

  // Load last synced summary from Firestore
  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingSummary(true);
      try {
        const existing = await loadWhatsAppSyncSummaryFromFirestore();
        if (active && existing) {
          setSavedSummary(existing);
          setAllParsedMessages(existing.recentMessages || []);
        }
      } catch (err) {
        console.warn('Could not load saved WhatsApp Drive summary:', err);
      } finally {
        if (active) setLoadingSummary(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Monitor Firebase Auth + in-memory Google Drive access token
  useEffect(() => {
    const unsubscribe = initGoogleDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setNeedsAuth(!token);
      },
      (user) => {
        setDriveUser(user);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const loadDriveFiles = useCallback(
    async (queryText = driveSearch, filter: DriveFileFilter = fileFilter) => {
      const token = getDriveAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setLoadingFiles(true);
      setStatusMessage(null);
      try {
        const files = await listDriveMessagingFiles(token, queryText, filter);
        setDriveFiles(files);
      } catch (err: any) {
        if (err instanceof DriveAuthExpiredError) {
          setNeedsAuth(true);
        }
        setStatusMessage({
          type: 'error',
          text: err?.message || 'No se pudieron listar los archivos de Google Drive.',
        });
      } finally {
        setLoadingFiles(false);
      }
    },
    [driveSearch, fileFilter]
  );

  const syncSpecificDriveFile = useCallback(
    async (file: DriveFileEntry, explicitToken?: string) => {
      const token = explicitToken || getDriveAccessToken();
      if (!token) {
        setNeedsAuth(true);
        setStatusMessage({
          type: 'error',
          text: 'Conecta tu cuenta de Google Drive primero para leer el archivo.',
        });
        return;
      }

      setSyncing(true);
      setStatusMessage(null);
      try {
        const rawText = await readDriveFileContent(token, file);
        const parsed = parseWhatsAppMessagingFile(rawText, file.name, file.mimeType);

        const nextSummary: WhatsAppDriveSyncSummary = {
          fileId: file.id,
          fileName: file.name,
          mimeType: file.mimeType,
          detectedFormat: parsed.detectedFormat,
          lastSyncedAt: new Date().toISOString(),
          syncedByEmail: driveUser?.email || '',
          totalMessages: parsed.totalMessages,
          uniqueContacts: parsed.uniqueContacts,
          songRequestsDetected: parsed.songRequestsDetected,
          dailyCounts: parsed.dailyCounts,
          recentMessages: parsed.messages.slice(0, 40),
        };

        await saveWhatsAppSyncToFirestore(nextSummary);

        // Persist linked file metadata & synced account email into SiteConfig
        await updateConfig({
          ...config,
          whatsappDriveSync: {
            fileId: file.id,
            fileName: file.name,
            mimeType: file.mimeType,
            preferredEmail: driveUser?.email || config.whatsappDriveSync?.preferredEmail || '',
            autoSyncOnConnect: config.whatsappDriveSync?.autoSyncOnConnect ?? false,
          },
        });

        setSavedSummary(nextSummary);
        setAllParsedMessages(parsed.messages);
        setShowFileBrowser(false);
        setStatusMessage({
          type: 'success',
          text: `Sincronizado "${file.name}": ${parsed.totalMessages} mensajes, ${parsed.uniqueContacts} contactos y ${parsed.songRequestsDetected} pedidos musicales.`,
        });
        if (onSynced) onSynced();
      } catch (err: any) {
        if (err instanceof DriveAuthExpiredError) {
          setNeedsAuth(true);
        }
        setStatusMessage({
          type: 'error',
          text: err?.message || 'Error al sincronizar el archivo desde Google Drive.',
        });
      } finally {
        setSyncing(false);
      }
    },
    [config, driveUser?.email, onSynced, updateConfig]
  );

  const handleGoogleLogin = async (forceAccountChooser = false) => {
    setIsLoggingIn(true);
    setStatusMessage(null);
    try {
      const hint =
        !forceAccountChooser && accountSelectMode === 'specific'
          ? targetAccountEmail.trim()
          : undefined;

      const result = await googleDriveSignIn({
        loginHint: hint || undefined,
        forceConsent: true,
      });

      const connectedEmail = result.user.email || '';
      setDriveUser(result.user);
      setNeedsAuth(false);
      if (connectedEmail) {
        setTargetAccountEmail(connectedEmail);
      }

      if (connectedEmail && connectedEmail !== config.whatsappDriveSync?.preferredEmail) {
        await updateConfig({
          ...config,
          whatsappDriveSync: {
            ...(config.whatsappDriveSync || {}),
            preferredEmail: connectedEmail,
          },
        });
      }

      if (!forceAccountChooser && linkedFileId && config.whatsappDriveSync?.autoSyncOnConnect) {
        await syncSpecificDriveFile(
          {
            id: linkedFileId,
            name: linkedFileName || 'Archivo de Mensajería',
            mimeType: linkedMimeType || 'application/octet-stream',
          },
          result.accessToken
        );
      } else {
        setShowFileBrowser(forceAccountChooser || !linkedFileId);
        const files = await listDriveMessagingFiles(result.accessToken, '', 'all');
        setDriveFiles(files);
        if (forceAccountChooser) {
          setStatusMessage({
            type: 'success',
            text: `Cuenta cambiada a ${connectedEmail || 'la nueva cuenta de Google'}. Selecciona el archivo de Drive que deseas sincronizar.`,
          });
        }
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'No se pudo completar el inicio de sesión con Google Drive.',
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDisconnectDrive = async () => {
    await logoutGoogleDrive();
    setDriveUser(null);
    setNeedsAuth(true);
    setDriveFiles([]);
    setShowFileBrowser(false);
  };

  const handleSyncLinkedFile = async () => {
    if (!linkedFileId) {
      setShowFileBrowser(true);
      await loadDriveFiles();
      return;
    }
    const token = getDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    try {
      const meta = await fetchDriveFileMetadata(token, linkedFileId);
      await syncSpecificDriveFile(meta, token);
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedsAuth(true);
      }
      setStatusMessage({
        type: 'error',
        text: err?.message || 'No se pudo acceder al archivo vinculado en Google Drive.',
      });
    }
  };

  const handleConnectManualDriveId = async (e: React.FormEvent) => {
    e.preventDefault();
    const extractedId = extractDriveFileId(manualFileInput);
    if (!extractedId) {
      setStatusMessage({
        type: 'error',
        text: 'Pega un enlace válido de Google Drive / Sheets o el ID del archivo.',
      });
      return;
    }
    const token = getDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setSyncing(true);
    setStatusMessage(null);
    try {
      const meta = await fetchDriveFileMetadata(token, extractedId);
      setManualFileInput('');
      await syncSpecificDriveFile(meta, token);
    } catch (err: any) {
      if (err instanceof DriveAuthExpiredError) {
        setNeedsAuth(true);
      }
      setStatusMessage({
        type: 'error',
        text: err?.message || 'No se pudo leer ese ID/enlace de Google Drive.',
      });
      setSyncing(false);
    }
  };

  const handleSyncContactsToDirectory = async () => {
    const sourceMessages =
      allParsedMessages.length > 0 ? allParsedMessages : savedSummary?.recentMessages || [];
    if (sourceMessages.length === 0) return;

    setSyncingContacts(true);
    setStatusMessage(null);
    try {
      const count = await syncWhatsAppContactsToOyentes(sourceMessages);
      setStatusMessage({
        type: 'success',
        text:
          count > 0
            ? `Se sincronizaron ${count} contactos de WhatsApp al directorio de Oyentes en Firestore.`
            : 'No se detectaron números de teléfono válidos en los mensajes cargados.',
      });
      if (onSynced) onSynced();
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Error al sincronizar contactos al directorio de Oyentes.',
      });
    } finally {
      setSyncingContacts(false);
    }
  };

  const visibleMessages = useMemo(() => {
    const base = allParsedMessages.length > 0 ? allParsedMessages : savedSummary?.recentMessages || [];
    const q = messageFilter.trim().toLowerCase();
    return base
      .filter((msg) => {
        if (onlySongRequests && !msg.isSongRequest) return false;
        if (!q) return true;
        return (
          msg.sender.toLowerCase().includes(q) ||
          (msg.phone || '').toLowerCase().includes(q) ||
          msg.text.toLowerCase().includes(q) ||
          (msg.location || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 50);
  }, [allParsedMessages, savedSummary?.recentMessages, messageFilter, onlySongRequests]);

  return (
    <div className="bg-gray-900/90 border border-emerald-500/25 rounded-3xl p-6 shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-800 pb-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center flex-shrink-0">
            <MessageCircle size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-black text-white">
                Sincronización WhatsApp desde Google Drive
              </h3>
              {savedSummary && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {getFormatBadgeLabel(savedSummary.detectedFormat)}
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Lee automáticamente tu archivo de data de mensajería (Google Sheets, CSV, JSON o exportación .TXT de WhatsApp) almacenado en Google Drive.
            </p>
          </div>
        </div>

        {/* Auth / Account Selection & Sync Controls */}
        <div className="flex flex-col items-start lg:items-end gap-2.5">
          {needsAuth ? (
            <div className="flex flex-col items-start lg:items-end gap-2.5 w-full lg:w-auto">
              <div className="flex flex-wrap items-center gap-2 bg-gray-950/80 border border-gray-800 rounded-xl p-1.5">
                <button
                  type="button"
                  onClick={() => setAccountSelectMode('chooser')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    accountSelectMode === 'chooser'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Elegir cuenta en Google
                </button>
                <button
                  type="button"
                  onClick={() => setAccountSelectMode('specific')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    accountSelectMode === 'specific'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Escribir correo específico
                </button>
              </div>

              {accountSelectMode === 'specific' && (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <input
                    type="email"
                    value={targetAccountEmail}
                    onChange={(e) => setTargetAccountEmail(e.target.value)}
                    placeholder="ejemplo@gmail.com"
                    className="bg-gray-950 border border-gray-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 min-w-[230px]"
                  />
                  {savedSummary?.syncedByEmail && savedSummary.syncedByEmail !== targetAccountEmail && (
                    <button
                      type="button"
                      onClick={() => setTargetAccountEmail(savedSummary.syncedByEmail || '')}
                      className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
                    >
                      Usar {savedSummary.syncedByEmail}
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => handleGoogleLogin(false)}
                disabled={isLoggingIn}
                className="gsi-material-button inline-flex items-center gap-3 bg-white hover:bg-gray-100 text-gray-800 font-semibold text-sm px-4 py-2.5 rounded-xl shadow-md transition-all disabled:opacity-60 border border-gray-300"
              >
                <span className="w-5 h-5 flex-shrink-0">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5 block">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </span>
                <span>{isLoggingIn ? 'Abriendo selector...' : 'Sign in with Google'}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap justify-end">
              <div className="px-3 py-1.5 rounded-xl bg-gray-950 border border-emerald-500/30 text-xs text-gray-200 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="truncate max-w-[190px]" title={driveUser?.email || ''}>
                  {driveUser?.email || 'Google Drive conectado'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleGoogleLogin(true)}
                disabled={isLoggingIn}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-bold text-sky-300 transition-colors disabled:opacity-60"
                title="Seleccionar otra cuenta de Google Drive"
              >
                <Users size={14} />
                <span>{isLoggingIn ? 'Cambiando...' : 'Cambiar Cuenta'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextOpen = !showFileBrowser;
                  setShowFileBrowser(nextOpen);
                  if (nextOpen && driveFiles.length === 0) {
                    loadDriveFiles();
                  }
                }}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-bold text-white transition-colors"
              >
                <FolderSearch size={15} className="text-amber-400" />
                <span>{linkedFileId ? 'Cambiar Archivo' : 'Elegir Archivo de Drive'}</span>
              </button>

              {linkedFileId && (
                <button
                  type="button"
                  onClick={handleSyncLinkedFile}
                  disabled={syncing}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-colors disabled:opacity-60 shadow-lg shadow-emerald-500/20"
                >
                  <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                  <span>{syncing ? 'Sincronizando...' : 'Sincronizar WhatsApp'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDisconnectDrive}
                title="Desconectar Google Drive"
                className="p-2 rounded-xl bg-gray-800 hover:bg-red-900/40 border border-gray-700 text-gray-400 hover:text-red-300 transition-colors"
              >
                <LogOut size={15} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/60 border-red-500/40 text-red-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
          )}
          <span className="break-words">{statusMessage.text}</span>
        </div>
      )}

      {/* Linked File Status Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 bg-gray-950/70 border border-gray-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Archivo Vinculado en Google Drive
            </span>
            {linkedFileId && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-gray-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config.whatsappDriveSync?.autoSyncOnConnect)}
                  onChange={(e) =>
                    updateConfig({
                      ...config,
                      whatsappDriveSync: {
                        ...(config.whatsappDriveSync || {}),
                        fileId: linkedFileId,
                        fileName: linkedFileName,
                        mimeType: linkedMimeType,
                        autoSyncOnConnect: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-gray-700 bg-gray-900 text-emerald-500 focus:ring-0"
                />
                <span>Auto-sincronizar al conectar</span>
              </label>
            )}
          </div>
          {loadingSummary ? (
            <div className="flex items-center gap-2 text-xs text-gray-400 mt-2">
              <Loader2 size={14} className="animate-spin" />
              <span>Cargando última sincronización...</span>
            </div>
          ) : linkedFileId ? (
            <div className="mt-2">
              <div className="text-sm font-bold text-white truncate flex items-center gap-2">
                <FileText size={16} className="text-emerald-400 flex-shrink-0" />
                <span className="truncate">{linkedFileName || linkedFileId}</span>
              </div>
              {savedSummary?.lastSyncedAt && (
                <p className="text-[11px] text-gray-500 mt-1 flex items-center gap-1.5 flex-wrap">
                  <Clock size={12} />
                  <span>Última sincronización: {formatDriveDate(savedSummary.lastSyncedAt)}</span>
                  {savedSummary.syncedByEmail && (
                    <span className="text-emerald-400/90 font-medium">
                      · Cuenta: {savedSummary.syncedByEmail}
                    </span>
                  )}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-gray-500 mt-2">
              Aún no hay ningún archivo seleccionado. Conecta Google Drive arriba para elegir tu archivo de mensajería.
            </p>
          )}
        </div>

        <div className="bg-gray-950/70 border border-gray-800 rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Mensajes Sincronizados
          </span>
          <div className="text-2xl font-black text-emerald-400 mt-1">
            {savedSummary?.totalMessages ?? 0}
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
            <Music2 size={11} className="text-amber-400" />
            <span>{savedSummary?.songRequestsDetected ?? 0} pedidos musicales detectados</span>
          </p>
        </div>

        <div className="bg-gray-950/70 border border-gray-800 rounded-2xl p-4 flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              Contactos Únicos
            </span>
            <div className="text-2xl font-black text-white mt-1 flex items-center gap-2">
              <span>{savedSummary?.uniqueContacts ?? 0}</span>
              <Users size={18} className="text-sky-400" />
            </div>
          </div>
          {savedSummary && savedSummary.recentMessages.length > 0 && (
            <button
              type="button"
              onClick={handleSyncContactsToDirectory}
              disabled={syncingContacts}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-400 hover:text-sky-300 disabled:opacity-50"
            >
              <UserPlus size={12} />
              <span>{syncingContacts ? 'Importando...' : 'Guardar en Directorio Oyentes'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Google Drive File Picker */}
      {!needsAuth && showFileBrowser && (
        <div className="bg-gray-950 border border-gray-800 rounded-2xl p-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  type="text"
                  value={driveSearch}
                  onChange={(e) => setDriveSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadDriveFiles(driveSearch, fileFilter);
                  }}
                  placeholder="Buscar archivo en Google Drive (ej. whatsapp, mensajes, pedidos)..."
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="button"
                onClick={() => loadDriveFiles(driveSearch, fileFilter)}
                disabled={loadingFiles}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                {loadingFiles ? 'Buscando...' : 'Buscar'}
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'sheets_csv', label: 'Hojas / CSV' },
                  { id: 'json', label: 'JSON' },
                  { id: 'txt', label: 'TXT / Docs' },
                ] as { id: DriveFileFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFileFilter(tab.id);
                    loadDriveFiles(driveSearch, tab.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    fileFilter === tab.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Direct Link / ID Input */}
          <form onSubmit={handleConnectManualDriveId} className="flex flex-col sm:flex-row gap-2 pt-1">
            <div className="relative flex-1">
              <Link2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                type="text"
                value={manualFileInput}
                onChange={(e) => setManualFileInput(e.target.value)}
                placeholder="O pega el enlace o ID del archivo de Google Drive / Google Sheets..."
                className="w-full bg-gray-900 border border-gray-800 rounded-xl pl-9 pr-3 py-2 text-xs text-gray-200 focus:outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={syncing || !manualFileInput.trim()}
              className="px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-bold text-white disabled:opacity-50"
            >
              Leer por Enlace / ID
            </button>
          </form>

          {/* Drive Files Table */}
          <div className="max-h-64 overflow-y-auto divide-y divide-gray-800/80 rounded-xl border border-gray-800 bg-gray-900/50">
            {loadingFiles ? (
              <div className="p-8 flex flex-col items-center justify-center text-gray-400 text-xs">
                <Loader2 size={22} className="animate-spin text-emerald-400 mb-2" />
                <span>Consultando archivos en tu Google Drive...</span>
              </div>
            ) : driveFiles.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No se encontraron archivos con ese filtro. Prueba limpiar la búsqueda o pegar el enlace directo arriba.
              </div>
            ) : (
              driveFiles.map((file) => {
                const isSheet = file.mimeType.includes('spreadsheet') || file.name.toLowerCase().endsWith('.csv');
                const isSelected = file.id === linkedFileId;
                return (
                  <div
                    key={file.id}
                    className={`px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-gray-800/60 transition-colors ${
                      isSelected ? 'bg-emerald-500/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isSheet ? (
                        <FileSpreadsheet size={18} className="text-emerald-400 flex-shrink-0" />
                      ) : (
                        <FileText size={18} className="text-amber-400 flex-shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{file.name}</p>
                        <p className="text-[11px] text-gray-500 truncate">
                          Modificado: {formatDriveDate(file.modifiedTime)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800"
                          title="Abrir en Google Drive"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => syncSpecificDriveFile(file)}
                        disabled={syncing}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black transition-colors disabled:opacity-50"
                      >
                        {syncing && isSelected ? 'Leyendo...' : 'Sincronizar'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Synced WhatsApp Messages Preview */}
      {savedSummary && savedSummary.recentMessages.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-gray-300">
              Mensajes Recientes Sincronizados ({visibleMessages.length})
            </h4>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  type="text"
                  value={messageFilter}
                  onChange={(e) => setMessageFilter(e.target.value)}
                  placeholder="Filtrar nombre, teléfono o mensaje..."
                  className="bg-gray-950 border border-gray-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 w-56"
                />
              </div>
              <button
                type="button"
                onClick={() => setOnlySongRequests((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                  onlySongRequests
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'bg-gray-950 border-gray-800 text-gray-400 hover:text-white'
                }`}
              >
                Solo Pedidos
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto rounded-2xl border border-gray-800 bg-gray-950/60 divide-y divide-gray-800/70">
            {visibleMessages.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No hay mensajes que coincidan con el filtro aplicado.
              </div>
            ) : (
              visibleMessages.map((msg) => (
                <div key={msg.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-gray-900/60">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white">{msg.sender}</span>
                      {msg.phone && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                          <Phone size={10} />
                          {msg.phone}
                        </span>
                      )}
                      {msg.isSongRequest && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                          Pedido Musical
                        </span>
                      )}
                      {msg.location && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 text-[10px] font-semibold">
                          {msg.location}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-300 break-words leading-relaxed">{msg.text}</p>
                  </div>
                  <span className="text-[11px] text-gray-500 whitespace-nowrap flex-shrink-0">
                    {msg.dateKey} · {msg.timeLabel}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
