import { WhatsAppDailyMetric, WhatsAppSyncedMessage } from '../types';

export interface WhatsAppParseResult {
  detectedFormat: 'json' | 'csv' | 'whatsapp-txt';
  messages: WhatsAppSyncedMessage[];
  totalMessages: number;
  uniqueContacts: number;
  songRequestsDetected: number;
  dailyCounts: Record<string, WhatsAppDailyMetric>;
}

const SONG_REQUEST_KEYWORDS = [
  'pedir',
  'pedido',
  'cancion',
  'canción',
  'tema',
  'musica',
  'música',
  'pon',
  'pongan',
  'suena',
  'suenen',
  'complac',
  'dedic',
  'salsa',
  'merengue',
  'vallenato',
  'reggaeton',
  'balada',
  'artista',
  'radio',
  'saludo',
  'buenisima',
  'buenísima',
];

const SYSTEM_LINE_PATTERNS = [
  /los mensajes y las llamadas est[aá]n cifrados/i,
  /messages and calls are end-to-end encrypted/i,
  /cre[oó] el grupo/i,
  /created group/i,
  /cambi[oó] el asunto/i,
  /cambi[oó] el ícono/i,
  /añadi[oó] a /i,
  /se uni[oó] usando/i,
  /sali[oó] del grupo/i,
  /elimin[oó] a /i,
];

const stripBom = (text: string) => text.replace(/^\uFEFF/, '').trim();

const normalizeHeaderKey = (key: string) =>
  key
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

const formatLocalDateKey = (dt: Date): string => {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatTimeLabel = (dt: Date): string => {
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const safeTruncate = (val: unknown, maxLen: number): string => {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim().slice(0, maxLen);
};

const parseFlexibleDate = (raw: unknown): Date | null => {
  if (raw === null || raw === undefined || raw === '') return null;

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    const dt = new Date(ms);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const str = String(raw).trim();
  if (!str) return null;

  // Pure numeric timestamp string
  if (/^\d{10,13}$/.test(str)) {
    const num = Number(str);
    const dt = new Date(str.length === 10 ? num * 1000 : num);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  // ISO YYYY-MM-DD (optionally with time)
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const dt = new Date(str.length === 10 ? `${str}T12:00:00` : str);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  // Latin / WhatsApp format: DD/MM/YYYY or DD/MM/YY with optional time & AM/PM
  const dmyMatch = str.match(
    /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)?)?/i
  );
  if (dmyMatch) {
    let day = Number(dmyMatch[1]);
    let month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;

    // Handle MM/DD if second token exceeds 12
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }

    let hour = dmyMatch[4] ? Number(dmyMatch[4]) : 12;
    const minute = dmyMatch[5] ? Number(dmyMatch[5]) : 0;
    const second = dmyMatch[6] ? Number(dmyMatch[6]) : 0;
    const ampm = (dmyMatch[7] || '').toLowerCase().replace(/[\s.]/g, '');

    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;

    const dt = new Date(year, month - 1, day, hour, minute, second);
    if (!Number.isNaN(dt.getTime())) return dt;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const looksLikeSongRequest = (text: string, typeHint = ''): boolean => {
  const combined = `${typeHint} ${text}`.toLowerCase();
  if (!combined.trim()) return false;
  return SONG_REQUEST_KEYWORDS.some((kw) => combined.includes(kw));
};

const extractField = (obj: Record<string, unknown>, aliases: string[]): string => {
  const entries = Object.entries(obj);
  for (const alias of aliases) {
    for (const [k, v] of entries) {
      if (normalizeHeaderKey(k) === alias && v !== undefined && v !== null && String(v).trim() !== '') {
        return String(v).trim();
      }
    }
  }
  return '';
};

const parseRecordsFromObjects = (items: Record<string, unknown>[]): WhatsAppSyncedMessage[] => {
  const messages: WhatsAppSyncedMessage[] = [];
  const fallbackNow = new Date();

  items.forEach((item, index) => {
    const rawDate =
      extractField(item, [
        'fecha',
        'date',
        'timestamp',
        'createdat',
        'fechahora',
        'datetime',
        'time',
        'hora',
        'sentat',
        'receivedat',
      ]) || item.timestamp;

    const dt = parseFlexibleDate(rawDate) || fallbackNow;
    const dateKey = formatLocalDateKey(dt);
    const timeLabel = formatTimeLabel(dt);

    const phone = safeTruncate(
      extractField(item, [
        'telefono',
        'phone',
        'celular',
        'whatsapp',
        'numero',
        'from',
        'senderphone',
        'waid',
        'chatid',
        'remitentenumero',
      ]).replace(/@s\.whatsapp\.net|@c\.us/gi, ''),
      40
    );

    const sender = safeTruncate(
      extractField(item, [
        'nombre',
        'name',
        'sender',
        'remitente',
        'pushname',
        'cliente',
        'oyente',
        'contacto',
        'author',
        'usuario',
      ]) || phone || 'Oyente WhatsApp',
      100
    );

    const songField = extractField(item, ['cancion', 'song', 'tema', 'artista', 'track']);
    const bodyField = extractField(item, [
      'mensaje',
      'message',
      'texto',
      'text',
      'body',
      'contenido',
      'content',
      'msg',
      'comentario',
      'descripcion',
    ]);
    const text = safeTruncate(
      songField && bodyField ? `${songField} — ${bodyField}` : bodyField || songField || '',
      300
    );

    if (!text && !phone && sender === 'Oyente WhatsApp') return;

    const typeHint = extractField(item, ['tipo', 'type', 'categoria', 'category', 'motivo']);
    const location = safeTruncate(
      extractField(item, ['zona', 'lugar', 'municipio', 'ciudad', 'location', 'sector']),
      80
    );

    messages.push({
      id: `wa-${dateKey}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      timestampIso: dt.toISOString(),
      dateKey,
      timeLabel,
      sender,
      phone: phone || undefined,
      text: text || '(Mensaje multimedia / sin texto)',
      isSongRequest: Boolean(songField) || looksLikeSongRequest(text, typeHint),
      location: location || undefined,
    });
  });

  return messages;
};

const parseCsvRows = (rawText: string): Record<string, unknown>[] => {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter = tabCount > commaCount && tabCount > semiCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const splitLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = splitLine(lines[0]).map((h, i) => h || `col_${i}`);
  const rows: Record<string, unknown>[] = [];

  for (let r = 1; r < lines.length; r++) {
    const cells = splitLine(lines[r]);
    if (cells.every((c) => c === '')) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? '';
    });
    rows.push(obj);
  }
  return rows;
};

const parseWhatsAppTxtExport = (rawText: string): WhatsAppSyncedMessage[] => {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const messages: WhatsAppSyncedMessage[] = [];

  // Supports Android & iOS WhatsApp txt exports:
  // 28/11/2026, 4:15 p. m. - Juan: Hola
  // [28/11/2026, 16:15:30] +58 414-1234567: Quiero pedir...
  const lineStartRegex =
    /^\[?(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})[,\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:a\.?\s*m\.?|p\.?\s*m\.?|am|pm))?)\]?(?:\s*[-–]\s*|\s+)([^:]{1,90}):\s*(.*)$/i;

  let current: WhatsAppSyncedMessage | null = null;

  lines.forEach((rawLine, idx) => {
    const line = rawLine.replace(/[\u200E\u200F\u202A-\u202E]/g, '').trim();
    if (!line) return;

    const match = line.match(lineStartRegex);
    if (match) {
      const [, datePart, timePart, senderRaw, msgText] = match;
      if (SYSTEM_LINE_PATTERNS.some((rx) => rx.test(msgText) || rx.test(senderRaw))) {
        current = null;
        return;
      }

      const dt = parseFlexibleDate(`${datePart} ${timePart}`) || new Date();
      const dateKey = formatLocalDateKey(dt);
      const timeLabel = formatTimeLabel(dt);
      const cleanSender = safeTruncate(senderRaw, 100);
      const phoneMatch = cleanSender.match(/(\+?\d[\d\s\-()]{6,}\d)/);
      const cleanText = safeTruncate(msgText, 300);

      current = {
        id: `watxt-${dateKey}-${idx}`,
        timestampIso: dt.toISOString(),
        dateKey,
        timeLabel,
        sender: cleanSender || 'Oyente WhatsApp',
        phone: phoneMatch ? safeTruncate(phoneMatch[1], 40) : undefined,
        text: cleanText || '(Multimedia)',
        isSongRequest: looksLikeSongRequest(cleanText),
      };
      messages.push(current);
    } else if (current && !SYSTEM_LINE_PATTERNS.some((rx) => rx.test(line))) {
      // Multi-line continuation of previous message
      current.text = safeTruncate(`${current.text} ${line}`, 300);
      if (!current.isSongRequest) {
        current.isSongRequest = looksLikeSongRequest(current.text);
      }
    }
  });

  return messages;
};

/**
 * Parses a messaging data file (JSON, CSV/Google Sheet export, or WhatsApp .txt export)
 * into normalized WhatsApp metrics and recent messages for the Dashboard.
 */
export const parseWhatsAppMessagingFile = (
  rawContent: string,
  fileName = '',
  mimeType = ''
): WhatsAppParseResult => {
  const cleaned = stripBom(rawContent);
  if (!cleaned) {
    return {
      detectedFormat: 'json',
      messages: [],
      totalMessages: 0,
      uniqueContacts: 0,
      songRequestsDetected: 0,
      dailyCounts: {},
    };
  }

  const lowerName = fileName.toLowerCase();
  let detectedFormat: 'json' | 'csv' | 'whatsapp-txt' = 'whatsapp-txt';
  let messages: WhatsAppSyncedMessage[] = [];

  const looksJson =
    mimeType.includes('json') ||
    lowerName.endsWith('.json') ||
    cleaned.startsWith('{') ||
    cleaned.startsWith('[');

  const looksCsv =
    mimeType.includes('csv') ||
    mimeType.includes('spreadsheet') ||
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.tsv');

  if (looksJson) {
    try {
      const parsed = JSON.parse(cleaned);
      detectedFormat = 'json';
      let records: Record<string, unknown>[] = [];

      if (Array.isArray(parsed)) {
        records = parsed.filter((r) => r && typeof r === 'object') as Record<string, unknown>[];
      } else if (parsed && typeof parsed === 'object') {
        const candidateKeys = ['messages', 'mensajes', 'data', 'chats', 'records', 'pedidos', 'whatsapp', 'rows', 'items', 'entries', 'contacts'];
        for (const key of candidateKeys) {
          if (Array.isArray(parsed[key])) {
            records = parsed[key].filter((r: unknown) => r && typeof r === 'object');
            break;
          }
        }
        if (records.length === 0) {
          // Single record object fallback
          records = [parsed as Record<string, unknown>];
        }
      }

      messages = parseRecordsFromObjects(records);
    } catch {
      // Fallback if file extension claimed JSON but content is CSV/TXT
      messages = [];
    }
  }

  if (messages.length === 0 && (looksCsv || (!looksJson && /^[^:\n]+[,;\t][^:\n]+\n/m.test(cleaned)))) {
    const rows = parseCsvRows(cleaned);
    if (rows.length > 0) {
      detectedFormat = 'csv';
      messages = parseRecordsFromObjects(rows);
    }
  }

  if (messages.length === 0) {
    const txtMsgs = parseWhatsAppTxtExport(cleaned);
    if (txtMsgs.length > 0) {
      detectedFormat = 'whatsapp-txt';
      messages = txtMsgs;
    } else {
      // Final fallback: treat non-empty lines as messages for today
      const today = new Date();
      const dateKey = formatLocalDateKey(today);
      const timeLabel = formatTimeLabel(today);
      const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      detectedFormat = looksCsv ? 'csv' : 'whatsapp-txt';
      messages = lines.slice(0, 500).map((line, idx) => ({
        id: `line-${dateKey}-${idx}`,
        timestampIso: today.toISOString(),
        dateKey,
        timeLabel,
        sender: 'Oyente WhatsApp',
        text: safeTruncate(line, 300),
        isSongRequest: looksLikeSongRequest(line),
      }));
    }
  }

  // Sort newest first
  messages.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));

  const uniqueSenderSet = new Set<string>();
  const dailySenderSets = new Map<string, Set<string>>();
  const dailyCounts: Record<string, WhatsAppDailyMetric> = {};
  let songRequestsDetected = 0;

  for (const msg of messages) {
    const senderIdentity = (msg.phone || msg.sender).toLowerCase().trim();
    if (senderIdentity) uniqueSenderSet.add(senderIdentity);
    if (msg.isSongRequest) songRequestsDetected += 1;

    if (!dailyCounts[msg.dateKey]) {
      dailyCounts[msg.dateKey] = { messages: 0, songRequests: 0, uniqueSenders: 0 };
      dailySenderSets.set(msg.dateKey, new Set());
    }
    dailyCounts[msg.dateKey].messages += 1;
    if (msg.isSongRequest) dailyCounts[msg.dateKey].songRequests += 1;
    if (senderIdentity) dailySenderSets.get(msg.dateKey)!.add(senderIdentity);
  }

  dailySenderSets.forEach((set, dk) => {
    if (dailyCounts[dk]) {
      dailyCounts[dk].uniqueSenders = set.size;
    }
  });

  return {
    detectedFormat,
    messages,
    totalMessages: messages.length,
    uniqueContacts: uniqueSenderSet.size,
    songRequestsDetected,
    dailyCounts,
  };
};
