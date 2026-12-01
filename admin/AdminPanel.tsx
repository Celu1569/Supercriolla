import React, { useState, useEffect, useCallback } from 'react';
import { useConfig } from '../context/ConfigContext';
import { SiteConfig, HeroSlide, PodcastEpisode, GalleryItem, NavItemConfig, FontFamily, Client, AutoDJTrack, AdBannerItem, AdBannerSlide, SeasonalBackgroundConfig, SeasonThemeId, VisualEffectId, BackgroundStyleType, LivePushNotification, PushCategory } from '../types';
import { Save, LogOut, Layout, Radio, Image as ImageIcon, Plus, Trash2, Youtube, Video, RectangleHorizontal, RectangleVertical, Home, Mic2, Grid, Link as LinkIcon, Upload, Monitor, Compass, Eye, EyeOff, FolderOpen, AlignLeft, AlignCenter, AlignRight, AlertTriangle, Loader2, FileImage, Download, RefreshCw, Database, Type, MessageSquare, Mic, Paperclip, Users, Phone, Calendar, Cloud, Globe, MapPin, MessageCircle, Facebook, Instagram, Newspaper, ChevronUp, ChevronDown, PlayCircle, Lock, Volume2, ListOrdered, Sparkles, Play, CheckCircle2, ExternalLink, Rss, FileText, X, Disc, ShieldCheck, Tv, Copy, Palette, Bell, BellRing, Send, Gift, Megaphone, Clock, BarChart3, Activity, BookOpen, Smartphone } from 'lucide-react';
import { SEASON_PRESETS, VISUAL_EFFECT_OPTIONS } from '../utils/seasonalPresets';
import { BackgroundEffects } from '../components/BackgroundEffects';
import { ListenerTrendsDashboard } from '../components/ListenerTrendsDashboard';
import { VisualizerManagerPanel } from '../components/VisualizerManagerPanel';
import { SongInsightsManagerPanel } from '../components/SongInsightsManagerPanel';
import { resolveDirectImageUrl } from '../utils/imageUrl';

// --- CONSTANTS ---
const FONT_OPTIONS: { value: FontFamily; label: string }[] = [
  { value: 'Inter', label: 'Inter (Moderno & Limpio)' },
  { value: 'Playfair Display', label: 'Playfair Display (Elegante Serif)' },
  { value: 'Lato', label: 'Lato (Amigable)' },
  { value: 'Montserrat', label: 'Montserrat (Geométrico Moderno)' },
  { value: 'Roboto', label: 'Roboto (Estándar Web)' },
  { value: 'Open Sans', label: 'Open Sans (Neutro)' },
  { value: 'Poppins', label: 'Poppins (Geométrico Suave)' },
  { value: 'Oswald', label: 'Oswald (Condensado Fuerte)' },
  { value: 'Raleway', label: 'Raleway (Elegante Fino)' },
  { value: 'Merriweather', label: 'Merriweather (Serif Leible)' },
  { value: 'Nunito', label: 'Nunito (Redondeado)' },
  { value: 'Ubuntu', label: 'Ubuntu (Tech / Moderno)' },
  { value: 'PT Sans', label: 'PT Sans (Humanista)' },
  { value: 'Source Sans 3', label: 'Source Sans (UI Focus)' },
  { value: 'Roboto Slab', label: 'Roboto Slab (Slab Serif)' },
  { value: 'Lora', label: 'Lora (Caligráfico Serif)' },
  { value: 'Work Sans', label: 'Work Sans (Grotesque)' },
  { value: 'Quicksand', label: 'Quicksand (Redondeado)' },
  { value: 'Fira Sans', label: 'Fira Sans (Legible)' },
  { value: 'Barlow', label: 'Barlow (Grotesque)' },
  { value: 'Helvetica', label: 'Helvetica (Clásico Sistema)' },
];

// --- COMPONENTS ---

interface TabButtonProps {
  id: string;
  activeTab: string;
  icon: React.ElementType;
  label: string;
  onClick: (id: string) => void;
}

import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { storage, db } from '../firebase';
import { v4 as uuidv4 } from 'uuid';

// --- IMAGE COMPRESSION UTILITY ---
const compressImage = (file: File, maxWidth = 800, quality = 0.6): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error("Could not get canvas context"));
                    return;
                }
                
                // Ensure canvas is transparent
                ctx.clearRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                
                // Determine output format based on input file type to preserve transparency
                let outputType = 'image/jpeg';
                if (file.type === 'image/png' || file.type === 'image/webp') {
                    outputType = file.type;
                }

                canvas.toBlob((blob) => {
                  if (blob) {
                    resolve(blob);
                  } else {
                    reject(new Error("Canvas to Blob failed"));
                  }
                }, outputType, quality);
            };
            img.onerror = (err) => reject(err);
        };
        reader.onerror = (err) => reject(err);
    });
};

const blobToDataUrl = (blob: Blob | File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(blob);
    });
};

const uploadFileToStorage = async (file: File, path: string): Promise<string> => {
  try {
    let finalFile: Blob | File = file;
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
    let contentType = isGif ? 'image/gif' : file.type;

    // Compress static images to keep file sizes lightweight; NEVER compress GIFs so animations remain intact
    if (!isGif && (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name))) {
        try {
            finalFile = await compressImage(file, 1200, 0.75);
        } catch (compErr) {
            console.warn("Image compression fallback to raw file:", compErr);
        }
        if (file.type === 'image/png' || file.type === 'image/webp') {
            contentType = file.type;
        } else {
            contentType = 'image/jpeg';
        }
    }
    
    // If Firebase Storage is available, attempt cloud upload
    if (storage) {
        try {
            const ext = isGif ? 'gif' : (file.name.split('.').pop() || 'jpg');
            const fileName = `${uuidv4()}.${ext}`;
            const storageRef = ref(storage, `${path}/${fileName}`);
            
            const metadata = { contentType };
            const snapshot = await uploadBytesResumable(storageRef, finalFile, metadata);
            const downloadURL = await getDownloadURL(snapshot.ref);
            return downloadURL;
        } catch (storageErr) {
            console.warn("Storage upload failed, falling back to compressed Data URL:", storageErr);
        }
    }
    
    // Fallback: Return compressed base64 data URL
    const dataUrl = await blobToDataUrl(finalFile);
    return dataUrl;
  } catch (err: any) {
    console.error("Upload fallback to file data URL:", err);
    return await blobToDataUrl(file);
  }
};


const TabButton: React.FC<TabButtonProps> = ({ id, activeTab, icon: Icon, label, onClick }) => (
  <button
    onClick={() => onClick(id)}
    className={`flex items-center space-x-2 px-5 py-3 rounded-xl transition-all whitespace-nowrap outline-none ${
      activeTab === id 
        ? 'bg-primary text-white shadow-lg shadow-primary/20 font-bold scale-105' 
        : 'text-gray-400 hover:bg-gray-800 hover:text-white'
    }`}
  >
    <Icon size={20} className={activeTab === id ? 'text-white' : 'text-gray-500'} />
    <span className="text-sm md:text-base">{label}</span>
  </button>
);

const InputGroup: React.FC<{ label: string; children?: React.ReactNode; className?: string }> = ({ label, children, className = "mb-8" }) => (
  <div className={className}>
    <label className="block text-sm md:text-base font-bold text-gray-300 mb-3 uppercase tracking-wide">{label}</label>
    {children}
  </div>
);

const AdminAuthManager: React.FC = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [status, setStatus] = useState<'idle' | 'success' | 'error' | 'short'>('idle');

    useEffect(() => {
        const fetchAuth = async () => {
            try {
                const authDocRef = doc(db, 'settings', 'auth');
                const snap = await getDoc(authDocRef);
                if (snap.exists()) {
                    const data = snap.data();
                    setUsername(data.username || '');
                    setPassword(data.password || '');
                }
                setLoading(false);
            } catch (e) {
                console.error("Error fetching auth", e);
                setLoading(false);
            }
        };
        fetchAuth();
    }, []);

    const handleSaveAuth = async () => {
        if (password.length < 8) {
            setStatus('short');
            setTimeout(() => setStatus('idle'), 4000);
            return;
        }

        setSaving(true);
        setStatus('idle');
        try {
            const authDocRef = doc(db, 'settings', 'auth');
            await setDoc(authDocRef, { username, password });
            setStatus('success');
            setTimeout(() => setStatus('idle'), 3000);
        } catch (e) {
            console.error("Error saving auth", e);
            setStatus('error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-gray-500">
                <Loader2 className="animate-spin mb-4" size={48} />
                <p>Cargando configuración de seguridad...</p>
            </div>
        );
    }

    return (
        <div className="animate-fade-in space-y-8">
            <SectionHeader 
                title="Seguridad y Acceso" 
                subtitle="Configura el usuario y la clave para entrar a este panel. Se ha eliminado la clave de fábrica por seguridad." 
            />
            
            <div className="bg-gray-800 p-8 rounded-2xl border border-gray-700 shadow-xl max-w-2xl mx-auto">
                <div className="flex items-center space-x-4 mb-8 pb-4 border-b border-gray-700">
                    <div className="w-12 h-12 bg-purple-600/20 rounded-full flex items-center justify-center text-purple-500">
                        <Lock size={24} />
                    </div>
                    <div>
                        <h3 className="text-xl font-bold text-white">Credenciales del Administrador</h3>
                        <p className="text-sm text-gray-400 font-medium">Define una clave segura de al menos 8 dígitos.</p>
                    </div>
                </div>

                <div className="space-y-6">
                    <InputGroup label="Nombre de Usuario">
                        <input 
                            type="text" 
                            value={username} 
                            onChange={e => setUsername(e.target.value)}
                            className="w-full bg-gray-900 border border-gray-700 text-white p-4 rounded-xl focus:border-purple-500 outline-none transition-all shadow-inner"
                            placeholder="Ej: administrador"
                        />
                    </InputGroup>

                    <InputGroup label="Clave de Acceso (Mínimo 8 dígitos)">
                        <div className="relative">
                            <input 
                                type="text" 
                                value={password} 
                                onChange={e => setPassword(e.target.value)}
                                className={`w-full bg-gray-900 border p-4 rounded-xl focus:border-purple-500 outline-none transition-all shadow-inner ${
                                    password.length > 0 && password.length < 8 ? 'border-amber-500/50 text-amber-200' : 'border-gray-700 text-white'
                                }`}
                                placeholder="Crea tu clave secreta..."
                            />
                            {password.length > 0 && password.length < 8 && (
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-amber-500 flex items-center gap-1 text-xs font-bold bg-amber-500/10 px-2 py-1 rounded">
                                    <AlertTriangle size={14} /> Faltan {8 - password.length}
                                </div>
                            )}
                        </div>
                        <p className="text-xs text-gray-500 mt-2 flex items-center">
                            <ShieldCheck size={12} className="mr-1 text-green-500" />
                            La clave de fábrica 'buenisima123' ya no funciona por seguridad.
                        </p>
                    </InputGroup>

                    <div className="pt-4">
                        {status === 'short' && (
                            <div className="mb-4 p-3 bg-amber-900/30 border border-amber-700/50 rounded-lg text-amber-300 text-xs font-bold animate-shake text-center">
                                ERROR: La clave debe tener al menos 8 dígitos.
                            </div>
                        )}
                        <button 
                            onClick={handleSaveAuth}
                            disabled={saving || !username || password.length < 8}
                            className={`w-full py-4 rounded-xl font-bold text-white transition-all transform active:scale-95 flex items-center justify-center shadow-lg ${
                                status === 'success' ? 'bg-green-600' :
                                status === 'error' ? 'bg-red-600' :
                                saving ? 'bg-gray-700' : 
                                (!username || password.length < 8) ? 'bg-gray-700 cursor-not-allowed opacity-50' : 'bg-purple-600 hover:bg-purple-700'
                            }`}
                        >
                            {saving ? <Loader2 size={20} className="animate-spin mr-2" /> : 
                             status === 'success' ? <CheckCircle2 size={20} className="mr-2" /> :
                             <Save size={20} className="mr-2" />}
                            
                            {saving ? 'Guardando...' : 
                             status === 'success' ? 'Credenciales Guardadas' :
                             status === 'error' ? 'Error al guardar' : 'Establecer Nueva Clave'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const SectionHeader: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({ title, subtitle, action }) => (
    <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-gray-700 pb-6 mb-8">
        <div className="mb-4 md:mb-0">
            <h2 className="text-3xl font-bold text-white tracking-tight">{title}</h2>
            {subtitle && <p className="text-gray-400 text-base mt-2">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
    </div>
);

// Standard Media Uploader (Vertical)
interface MediaUploaderProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: 'image' | 'video' | 'audio';
}

const MediaUploader: React.FC<MediaUploaderProps> = ({ label, value, onChange, type = 'image' }) => {
  const [activeMethod, setActiveMethod] = useState<'url' | 'upload'>('url');
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (type === 'video') {
        alert("Para videos, recomendamos usar enlaces de YouTube. Subir videos directamente llenará el almacenamiento del navegador.");
        return;
    }

    try {
        setIsProcessing(true);
        const urlToSave = await uploadFileToStorage(file, 'uploads');
        onChange(urlToSave);
    } catch (error: any) {
        console.error("Error compressing/uploading:", error);
        if (error?.message === 'storage/unauthorized') {
             alert(`⚠️ ERROR DE PERMISOS DE FIREBASE STORAGE ⚠️\n\nNo tienes permiso para subir. Esto pasa porque Firebase Storage bloquea las subidas por seguridad.\n\nPara solucionarlo, debes ir a tu consola de Firebase:\n1. Ve a "Build" > "Storage" > pestaña "Reglas" (Rules).\n2. Cambia la regla a: allow read, write: if true;\n3. Dale a "Publicar" (Publish).`);
        } else {
             alert(`Hubo un error al procesar o subir el archivo: ${error?.message || 'Error de red o permisos.'}`);
        }
    } finally {
        setIsProcessing(false);
    }
  };

  return (
    <div className="mb-6">
      <label className="block text-sm font-bold text-gray-300 mb-2">{label}</label>
      <div className="bg-gray-800 border border-gray-700 rounded-lg overflow-hidden shadow-sm transition-shadow hover:shadow-md">
        
        <div className="flex border-b border-gray-700 bg-gray-900">
            <button onClick={() => setActiveMethod('url')} className={`flex-1 py-2 text-xs font-bold flex items-center justify-center space-x-2 transition-colors ${activeMethod === 'url' ? 'bg-gray-800 text-primary border-t-2 border-primary' : 'text-gray-400 hover:text-gray-200'}`}>
                <LinkIcon size={14} /> <span>URL</span>
            </button>
            <button onClick={() => setActiveMethod('upload')} className={`flex-1 py-2 text-xs font-bold flex items-center justify-center space-x-2 transition-colors ${activeMethod === 'upload' ? 'bg-gray-800 text-primary border-t-2 border-primary' : 'text-gray-400 hover:text-gray-200'}`}>
                <Monitor size={14} /> <span>PC</span>
            </button>
        </div>

        <div className="p-4">
            {activeMethod === 'url' && (
                <div className="relative">
                    <input 
                        type="text" 
                        value={value || ''} 
                        onChange={(e) => onChange(e.target.value)} 
                        className="w-full bg-gray-900 border border-gray-600 pl-9 pr-3 py-2 rounded-lg text-sm text-white focus:ring-2 focus:ring-primary/50 outline-none placeholder-gray-500" 
                        placeholder="https://..." 
                    />
                    <div className="absolute left-3 top-2.5 text-gray-500">{type === 'image' ? <ImageIcon size={16}/> : type === 'audio' ? <Volume2 size={16}/> : <Youtube size={16}/>}</div>
                </div>
            )}
            {activeMethod === 'upload' && (
                <div className={`border-2 border-dashed border-primary/20 bg-primary/10 rounded-lg p-6 text-center relative cursor-pointer ${isProcessing ? 'opacity-50' : ''}`}>
                    <input type="file" accept={type === 'audio' ? 'audio/*' : 'image/*,.gif'} onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10" disabled={isProcessing} />
                    <div className="pointer-events-none space-y-1">
                        {isProcessing ? <Loader2 size={28} className="animate-spin text-primary mx-auto" /> : <Upload size={28} className="mx-auto text-primary/50" />}
                        {type === 'image' && (
                          <p className="text-[11px] text-gray-400">JPG, PNG, WEBP o GIF animado</p>
                        )}
                    </div>
                </div>
            )}
        </div>
        {value && type === 'image' && (
             <div className="h-32 w-full bg-gray-900 border-t border-gray-700 flex items-center justify-center overflow-hidden relative">
                <img src={resolveDirectImageUrl(value)} className="h-full object-contain" referrerPolicy="no-referrer" />
                {(/\.gif(\?|#|$)/i.test(value) || value.startsWith('data:image/gif')) && (
                  <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-black uppercase tracking-wider shadow">
                    GIF Animado
                  </span>
                )}
             </div>
        )}
        {value && type === 'audio' && (
             <div className="w-full bg-gray-900 border-t border-gray-700 p-2 flex items-center justify-center">
                <audio src={value} controls className="w-full max-w-sm h-10" />
             </div>
        )}
      </div>
    </div>
  );
};

// --- AUTO DJ MANAGER ---
interface AutoDJManagerProps {
    tracks: AutoDJTrack[];
    mode: 'alphabetical' | 'random';
    onChange: (tracks: AutoDJTrack[], mode: 'alphabetical' | 'random') => void;
}

const AutoDJManager: React.FC<AutoDJManagerProps> = ({ tracks = [], mode = 'alphabetical', onChange }) => {
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        setIsUploading(true);
        setUploadProgress(0);
        
        try {
            const newTracks: AutoDJTrack[] = [];
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                const url = await uploadFileToStorage(file, 'auto_dj');
                newTracks.push({
                    id: uuidv4(),
                    url,
                    title: file.name.replace(/\.[^/.]+$/, "")
                });
                setUploadProgress(Math.round(((i + 1) / files.length) * 100));
            }
            
            onChange([...tracks, ...newTracks], mode);
        } catch (error: any) {
            console.error("Error uploading Auto DJ tracks:", error);
             if (error?.message === 'storage/unauthorized') {
                alert(`⚠️ ERROR DE PERMISOS DE FIREBASE STORAGE ⚠️`);
             } else {
                alert(`Error: ${error?.message}`);
             }
        } finally {
            setIsUploading(false);
            setUploadProgress(0);
            if(e.target) e.target.value = ''; // Reset
        }
    };

    const removeTrack = (idToRemove: string) => {
        onChange(tracks.filter(t => t.id !== idToRemove), mode);
    };
    
    const updateAutoDJMode = (newMode: 'alphabetical' | 'random') => {
        onChange(tracks, newMode);
    };

    return (
        <div className="bg-gray-800 p-4 rounded-xl border border-gray-700">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
                <div>
                     <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <Volume2 size={16} className="text-primary" /> Auto DJ (Playlist de Respaldo)
                     </h4>
                     <p className="text-xs text-gray-400 mt-1">
                        Sube varias canciones que sonarán automáticamente si el streaming principal se cae.
                     </p>
                </div>
                <div className="flex flex-row items-center gap-2 w-full sm:w-auto overflow-hidden">
                    <select 
                        value={mode} 
                        onChange={(e) => updateAutoDJMode(e.target.value as any)}
                        className="bg-gray-900 border border-gray-600 text-sm text-white rounded p-2 focus:ring-1 focus:ring-primary flex-1"
                    >
                        <option value="alphabetical">En orden (Alfabetico/Subida)</option>
                        <option value="random">Aleatorio (Random)</option>
                    </select>
                    
                    <label className={`cursor-pointer bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 px-3 py-2 rounded text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                        {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16}/>}
                        <span>{isUploading ? `${uploadProgress}%` : 'Subir Música'}</span>
                        <input type="file" accept="audio/*" multiple onChange={handleFileUpload} className="hidden" disabled={isUploading} />
                    </label>
                </div>
            </div>

            {tracks.length === 0 ? (
                <div className="text-center py-8 bg-gray-900/50 rounded-lg border border-dashed border-gray-700">
                    <Volume2 size={32} className="mx-auto text-gray-600 mb-2" />
                    <p className="text-gray-400 text-sm">No hay canciones en el Auto DJ.</p>
                </div>
            ) : (
                <div className="max-h-60 overflow-y-auto pr-2 space-y-2">
                    {tracks.map((track, i) => (
                        <div key={track.id} className="flex flex-row items-center justify-between bg-gray-900 p-2 rounded border border-gray-700 hover:border-gray-600 group">
                            <div className="flex flex-row items-center gap-3 overflow-hidden">
                                <span className="text-gray-500 font-mono text-xs w-5 text-right">{i + 1}.</span>
                                <input 
                                    className="bg-transparent border-none text-sm text-gray-200 focus:outline-none focus:ring-1 focus:ring-primary w-full truncate" 
                                    value={track.title} 
                                    onChange={(e) => {
                                        const newTracks = [...tracks];
                                        newTracks[i].title = e.target.value;
                                        onChange(newTracks, mode);
                                    }}
                                />
                            </div>
                            <button onClick={() => removeTrack(track.id)} className="text-red-400/50 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100 p-1">
                                <Trash2 size={16} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

// --- COMPACT HERO SLIDE COMPONENT ---
interface CompactHeroSlideProps {
    slide: HeroSlide;
    index: number;
    total: number;
    isCollapsed: boolean;
    onUpdate: (field: keyof HeroSlide, value: any) => void;
    onRemove: () => void;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onToggleCollapse: (e: React.MouseEvent) => void;
}

const CompactHeroSlide: React.FC<CompactHeroSlideProps> = ({ slide, index, total, isCollapsed, onUpdate, onRemove, onMoveUp, onMoveDown, onToggleCollapse }) => {
    const [isUploading, setIsUploading] = useState(false);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setIsUploading(true);
            const urlToSave = await uploadFileToStorage(file, 'hero_slides');
            onUpdate('image', urlToSave);
        } catch (err: any) {
             console.error("Error uploading hero slide:", err);
             if (err?.message === 'storage/unauthorized') {
                alert(`⚠️ ERROR DE PERMISOS DE FIREBASE STORAGE ⚠️\n\nNo tienes permiso para subir. Esto pasa porque Firebase Storage bloquea las subidas por seguridad.\n\nPara solucionarlo, debes ir a tu consola de Firebase:\n1. Ve a "Build" > "Storage" > pestaña "Reglas" (Rules).\n2. Cambia la regla a: allow read, write: if true;\n3. Dale a "Publicar" (Publish).`);
             } else {
                alert(`Error al procesar o subir la imagen: ${err?.message || 'Error desconocido'}`);
             }
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <div className="bg-gray-800 border border-gray-700 rounded-lg shadow-sm hover:shadow-md transition-shadow relative overflow-hidden flex flex-col justify-between">
             <div className="bg-gray-700 px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-gray-600/50 transition-colors" onClick={onToggleCollapse}>
                 <div className="flex items-center gap-3">
                     <div className="flex flex-col">
                         <button onClick={(e) => { e.stopPropagation(); onMoveUp(); }} disabled={index === 0} className={`p-0.5 ${index === 0 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronUp size={16}/></button>
                         <button onClick={(e) => { e.stopPropagation(); onMoveDown(); }} disabled={index === total - 1} className={`p-0.5 ${index === total - 1 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronDown size={16}/></button>
                     </div>
                     <span className="bg-gray-900 text-gray-500 font-bold px-2 py-1 rounded-lg text-sm border border-gray-700">{index + 1}</span>
                     <h4 className="text-sm font-bold text-white flex items-center truncate max-w-[200px] md:max-w-[400px]">
                         {slide.title || 'Slide sin título'}
                     </h4>
                 </div>
                 <div className="flex items-center gap-4">
                     <span className="text-gray-400">
                         {isCollapsed ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                     </span>
                     <button onClick={(e) => { e.stopPropagation(); onRemove(); }} className="text-red-400 hover:text-red-300 transition-colors p-1.5 bg-red-900/20 rounded-lg border border-red-900/50 flex items-center justify-center" title="Eliminar"><Trash2 size={16}/></button>
                 </div>
             </div>
             
             {!isCollapsed && (
             <div className="p-4 flex flex-col gap-4 border-t border-gray-700/50">
                 {/* Top: Large Image Preview */}
                 <div className="w-full">
                     <div className="relative aspect-[16/5] md:aspect-[21/6] bg-gray-900 rounded-lg overflow-hidden border border-gray-600 group shadow-inner">
                         {slide.image ? (
                             <img src={slide.image} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                         ) : (
                             <div className="flex items-center justify-center h-full text-gray-600"><FileImage size={48} className="opacity-20"/></div>
                         )}
                         
                         {/* Real-time Text Preview Overlay */}
                         <div 
                             className={`absolute inset-0 flex flex-col pointer-events-none bg-black/40 p-6 md:p-8 ${
                                 slide.alignment === 'left' ? 'items-start text-left' : 
                                 slide.alignment === 'right' ? 'items-end text-right' : 
                                 'items-center text-center'
                             } ${
                                 slide.verticalAlignment === 'top' ? 'justify-start pt-6 md:pt-10' : 
                                 slide.verticalAlignment === 'bottom' ? 'justify-end pb-6 md:pb-10' : 
                                 'justify-center'
                             }`}
                         >
                             <div style={{ maxWidth: slide.contentMaxWidth ? `${slide.contentMaxWidth / 3.5}px` : '100%', transform: `translate(${slide.offsetX ? slide.offsetX/3.5 : 0}px, ${slide.offsetY ? slide.offsetY/3.5 : 0}px)` }}>
                                 <h5 
                                     className="font-bold leading-tight mb-2"
                                     style={{ 
                                         fontFamily: slide.titleFont ? `"${slide.titleFont}", sans-serif` : undefined,
                                         fontWeight: slide.titleBold ? 'bold' : 'normal',
                                         backgroundColor: slide.titleHighlight ? slide.titleHighlightColor || 'rgba(251, 191, 36, 0.4)' : 'transparent',
                                         padding: slide.titleHighlight ? '2px 8px' : '0',
                                         borderRadius: slide.titleHighlight ? '4px' : '0',
                                         display: slide.titleHighlight ? 'inline-block' : 'block',
                                         color: slide.titleColor || '#ffffff',
                                         fontSize: `${Math.max(12, (slide.titleSize || 40) / 2.5)}px`,
                                         textShadow: slide.titleShadow === 'strong' ? '0 2px 4px rgba(0,0,0,0.8)' : slide.titleShadow === 'soft' ? '0 1px 2px rgba(0,0,0,0.5)' : 'none',
                                         ...(slide.titleOutline === 'dark' ? { WebkitTextStroke: '0.5px black' } : 
                                            slide.titleOutline === 'light' ? { WebkitTextStroke: '0.2px white' } : 
                                            slide.titleOutline === 'custom' ? { WebkitTextStroke: `${(slide.titleOutlineWidth || 1) / 4}px ${slide.titleOutlineColor}` } : {})
                                     }}
                                 >
                                     {slide.title || 'Título del Banner'}
                                 </h5>
                                 <p 
                                     className="opacity-90 leading-tight mb-4"
                                     style={{ 
                                         fontFamily: slide.subtitleFont ? `"${slide.subtitleFont}", sans-serif` : undefined,
                                         fontWeight: slide.subtitleBold ? 'bold' : 'normal',
                                         backgroundColor: slide.subtitleHighlight ? slide.subtitleHighlightColor || 'rgba(251, 191, 36, 0.2)' : 'transparent',
                                         padding: slide.subtitleHighlight ? '2px 6px' : '0',
                                         borderRadius: slide.subtitleHighlight ? '4px' : '0',
                                         display: slide.subtitleHighlight ? 'inline-block' : 'block',
                                         color: slide.subtitleColor || '#ffffff',
                                         fontSize: `${Math.max(8, (slide.subtitleSize || 20) / 2.5)}px`,
                                         textShadow: slide.subtitleShadow === 'strong' ? '0 2px 4px rgba(0,0,0,0.8)' : slide.subtitleShadow === 'soft' ? '0 1px 2px rgba(0,0,0,0.5)' : 'none',
                                         ...(slide.subtitleOutline === 'dark' ? { WebkitTextStroke: '0.3px black' } : 
                                            slide.subtitleOutline === 'light' ? { WebkitTextStroke: '0.1px white' } : 
                                            slide.subtitleOutline === 'custom' ? { WebkitTextStroke: `${(slide.subtitleOutlineWidth || 1) / 4}px ${slide.subtitleOutlineColor}` } : {})
                                     }}
                                 >
                                     {slide.subtitle || 'Subtítulo descriptivo del banner'}
                                 </p>
                                 {slide.showButton && (
                                     <div 
                                        className="px-4 py-1.5 rounded-full font-bold text-[10px] md:text-xs shadow-lg inline-block"
                                        style={{ 
                                            backgroundColor: slide.buttonColor || '#ffffff',
                                            color: slide.buttonTextColor || '#000000'
                                        }}
                                     >
                                         {slide.buttonText || "Botón"}
                                     </div>
                                 )}
                             </div>
                         </div>
                         <div className="absolute top-2 left-2 bg-primary/80 text-[10px] text-white px-2 py-0.5 rounded uppercase tracking-widest font-bold shadow-lg backdrop-blur-sm">Vista Previa</div>
                     </div>
                     
                     <div className="flex items-center gap-2 mt-2">
                         <div className="relative flex-grow">
                             <input 
                                type="text" 
                                value={slide.image || ''} 
                                onChange={(e) => onUpdate('image', e.target.value)}
                                className="w-full bg-gray-900 border border-gray-600 rounded text-xs py-1.5 pl-2 pr-2 text-gray-300 focus:ring-1 focus:ring-primary placeholder-gray-600 font-mono"
                                placeholder="URL de la imagen (https://...)"
                                disabled={isUploading}
                             />
                         </div>
                         <label className={`cursor-pointer bg-gray-700 hover:bg-gray-600 text-gray-300 px-3 py-1.5 rounded border border-gray-600 flex items-center gap-2 text-xs font-bold transition-colors ${isUploading ? 'opacity-50 pointer-events-none' : ''}`} title="Subir desde mi PC">
                             {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Monitor size={14}/>}
                             <span>{isUploading ? 'SUBIENDO...' : 'SUBIR'}</span>
                             <input type="file" accept="image/*,.gif" onChange={handleFileUpload} className="hidden" disabled={isUploading} />
                         </label>
                     </div>
                 </div>

                 {/* Bottom: Controls Grid */}
                 <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2 border-t border-gray-700">
                     {/* Text Inputs */}
                     <div className="md:col-span-7 flex flex-col gap-4">
                         <div className="space-y-3">
                             <div>
                                 <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1 block">Título Principal</label>
                                 <input 
                                    type="text" 
                                    value={slide.title || ''}
                                    onChange={(e) => onUpdate('title', e.target.value)}
                                    className="w-full bg-gray-900 border border-gray-600 rounded px-3 py-2 text-sm font-bold text-white placeholder-gray-500 focus:border-primary outline-none transition-colors"
                                    placeholder="Título Principal"
                                 />
                             </div>
                             <div>
                                 <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1 block">Subtítulo Descriptivo</label>
                                 <textarea 
                                    value={slide.subtitle || ''}
                                    onChange={(e) => onUpdate('subtitle', e.target.value)}
                                    className="w-full bg-gray-900 border border-gray-600 rounded px-3 py-2 text-xs text-gray-300 placeholder-gray-500 focus:border-primary outline-none transition-colors h-16 resize-none"
                                    placeholder="Subtítulo descriptivo"
                                 />
                             </div>
                         </div>

                         <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-700">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center">
                                    <input 
                                        type="checkbox" 
                                        id={`btn-toggle-${slide.id}`}
                                        checked={!!slide.showButton} 
                                        onChange={(e) => onUpdate('showButton', e.target.checked)}
                                        className="mr-2 h-4 w-4 accent-primary bg-gray-700 border-gray-600 rounded"
                                    />
                                    <label htmlFor={`btn-toggle-${slide.id}`} className="text-[10px] font-bold text-gray-300 uppercase tracking-widest cursor-pointer">Activar Botón de Acción</label>
                                </div>
                            </div>
                            
                            {slide.showButton && (
                                <div className="grid grid-cols-2 gap-3">
                                    <input 
                                        type="text" 
                                        value={slide.buttonText || ''} 
                                        onChange={(e) => onUpdate('buttonText', e.target.value)}
                                        className="bg-gray-950 border border-gray-700 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600"
                                        placeholder="Texto del Botón"
                                    />
                                    <input 
                                        type="text" 
                                        value={slide.buttonLink || ''} 
                                        onChange={(e) => onUpdate('buttonLink', e.target.value)}
                                        className="bg-gray-950 border border-gray-700 rounded px-3 py-1.5 text-xs text-white placeholder-gray-600"
                                        placeholder="Enlace (ej: #podcast)"
                                    />
                                </div>
                            )}
                         </div>
                     </div>

                     {/* Style Controls */}
                     <div className="md:col-span-5 flex flex-col gap-4">
                          <div className="flex justify-between items-center bg-gray-900/50 p-2 px-3 rounded-lg border border-gray-700">
                              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Alineación H/V</span>
                              <div className="flex gap-2">
                                  <div className="flex bg-gray-800 rounded p-0.5" title="Alineación Horizontal">
                                     {(['left', 'center', 'right'] as const).map(align => (
                                         <button
                                             key={align}
                                             onClick={() => onUpdate('alignment', align)}
                                             className={`p-1 rounded transition-all ${slide.alignment === align ? 'bg-primary shadow-lg text-white' : 'text-gray-400 hover:text-gray-200'}`}
                                         >
                                             {align === 'left' ? <AlignLeft size={16}/> : align === 'center' ? <AlignCenter size={16}/> : <AlignRight size={16}/>}
                                         </button>
                                     ))}
                                  </div>
                                  <div className="flex bg-gray-800 rounded p-0.5" title="Alineación Vertical">
                                      {(['top', 'center', 'bottom'] as const).map(valign => (
                                          <button
                                              key={valign}
                                              onClick={() => onUpdate('verticalAlignment', valign)}
                                              className={`p-1 rounded transition-all ${slide.verticalAlignment === valign ? 'bg-secondary text-primary shadow-lg font-bold px-1' : 'text-gray-400 hover:text-gray-200 px-1'}`}
                                          >
                                              <Layout size={16} className={valign === 'top' ? 'rotate-180' : valign === 'bottom' ? '' : 'opacity-40'} />
                                          </button>
                                      ))}
                                  </div>
                              </div>
                          </div>

                          <div className="flex justify-between items-center bg-gray-900/50 p-2 px-3 rounded-lg border border-gray-700">
                               <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Ancho Contenido</span>
                               <div className="flex items-center bg-gray-950 border border-gray-700 rounded px-2">
                                   <input 
                                       type="range" 
                                       min="300" 
                                       max="1400" 
                                       step="50"
                                       value={slide.contentMaxWidth || 800} 
                                       onChange={e => onUpdate('contentMaxWidth', parseInt(e.target.value))} 
                                       className="w-24 mr-2 accent-primary h-1" 
                                   />
                                   <span className="text-[10px] text-white w-8 text-right font-mono">{slide.contentMaxWidth || 800}</span>
                               </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-2">
                              <div className="flex justify-between items-center bg-gray-900/50 p-2 rounded-lg border border-gray-700">
                                   <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Posición X</span>
                                   <div className="flex items-center bg-gray-950 border border-gray-700 rounded px-2 w-[110px]">
                                       <input 
                                           type="range" 
                                           min="-1000" 
                                           max="1000" 
                                           step="10"
                                           value={slide.offsetX || 0} 
                                           onChange={e => onUpdate('offsetX', parseInt(e.target.value))} 
                                           className="w-full mr-2 accent-primary h-1" 
                                       />
                                       <span className="text-[9px] text-white w-6 text-right font-mono">{slide.offsetX || 0}</span>
                                   </div>
                              </div>
                              <div className="flex justify-between items-center bg-gray-900/50 p-2 rounded-lg border border-gray-700">
                                   <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Posición Y</span>
                                   <div className="flex items-center bg-gray-950 border border-gray-700 rounded px-2 w-[110px]">
                                       <input 
                                           type="range" 
                                           min="-500" 
                                           max="500" 
                                           step="10"
                                           value={slide.offsetY || 0} 
                                           onChange={e => onUpdate('offsetY', parseInt(e.target.value))} 
                                           className="w-full mr-2 accent-primary h-1" 
                                       />
                                       <span className="text-[9px] text-white w-6 text-right font-mono">{slide.offsetY || 0}</span>
                                   </div>
                              </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3">
                              {/* Title Style Card */}
                              <div className="bg-gray-800/50 p-3 rounded-lg border border-gray-700 space-y-3">
                                  <div className="flex justify-between items-center">
                                      <label className="text-[10px] font-bold text-primary uppercase tracking-widest">Título</label>
                                      <div className="flex items-center gap-2">
                                          <input type="color" value={slide.titleColor || '#ffffff'} onChange={e => onUpdate('titleColor', e.target.value)} className="w-5 h-5 rounded cursor-pointer border-none p-0 bg-transparent" title="Color de fuente" />
                                          <div className="flex items-center bg-gray-950 border border-gray-700 rounded px-1">
                                              <span className="text-[8px] text-gray-500 mr-1">TALLA</span>
                                              <input type="number" value={slide.titleSize || 48} onChange={e => onUpdate('titleSize', parseInt(e.target.value))} className="w-8 bg-transparent border-none py-0.5 text-[10px] text-white focus:outline-none" />
                                          </div>
                                      </div>
                                  </div>
                                  
                                  <select 
                                     value={slide.titleFont || 'Inter'} 
                                     onChange={(e) => onUpdate('titleFont', e.target.value)}
                                     className="w-full text-[10px] border border-gray-700 rounded py-1 px-2 bg-gray-950 text-white focus:outline-none"
                                  >
                                      {FONT_OPTIONS.map(font => (
                                          <option key={font.value} value={font.value}>{font.label}</option>
                                      ))}
                                  </select>

                                  <div className="flex items-center gap-4 bg-gray-950/50 p-2 rounded border border-gray-700">
                                  <div className="flex items-center gap-1.5 pointer-events-auto">
                                          <input 
                                              type="checkbox" 
                                              id={`title-bold-${slide.id}`}
                                              checked={!!slide.titleBold} 
                                              onChange={(e) => onUpdate('titleBold', e.target.checked)}
                                              className="h-3.5 w-3.5 accent-primary rounded border-gray-600 bg-gray-800"
                                          />
                                          <label htmlFor={`title-bold-${slide.id}`} className="text-[10px] font-bold text-gray-400 uppercase tracking-widest cursor-pointer">Negrita</label>
                                      </div>
                                      <div className="flex items-center gap-1.5 pointer-events-auto">
                                          <input 
                                              type="checkbox" 
                                              id={`title-highlight-${slide.id}`}
                                              checked={!!slide.titleHighlight} 
                                              onChange={(e) => onUpdate('titleHighlight', e.target.checked)}
                                              className="h-3.5 w-3.5 accent-primary rounded border-gray-600 bg-gray-800"
                                          />
                                          <label htmlFor={`title-highlight-${slide.id}`} className="text-[10px] font-bold text-gray-400 uppercase tracking-widest cursor-pointer">Resaltado</label>
                                          {slide.titleHighlight && (
                                              <input 
                                                  type="color" 
                                                  value={slide.titleHighlightColor || '#fbbf24'} 
                                                  onChange={(e) => onUpdate('titleHighlightColor', e.target.value)} 
                                                  className="w-3.5 h-3.5 rounded-full cursor-pointer border border-gray-600 p-0 bg-transparent flex-shrink-0" 
                                                  title="Color de resaltado"
                                              />
                                          )}
                                      </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                      <select 
                                         value={slide.titleShadow || 'none'} 
                                         onChange={(e) => onUpdate('titleShadow', e.target.value)}
                                         className="w-full text-[10px] border border-gray-700 rounded py-1 px-2 bg-gray-950 text-white focus:outline-none"
                                      >
                                          <option value="none">Sin Sombra</option>
                                          <option value="soft">Sombra Suave</option>
                                          <option value="strong">Sombra Fuerte</option>
                                      </select>
                                      <select 
                                         value={slide.titleOutline || 'none'} 
                                         onChange={(e) => onUpdate('titleOutline', e.target.value)}
                                         className="w-full text-[10px] border border-gray-700 rounded py-1 px-2 bg-gray-950 text-white focus:outline-none"
                                      >
                                          <option value="none">Sin Borde</option>
                                          <option value="light">Borde Claro</option>
                                          <option value="dark">Borde Obscuro</option>
                                          <option value="custom">Personalizado</option>
                                      </select>
                                  </div>

                                  {slide.titleOutline === 'custom' && (
                                      <div className="flex items-center justify-between bg-gray-950/50 p-2 rounded border border-gray-700">
                                           <div className="flex items-center gap-2">
                                               <span className="text-[8px] text-gray-400 uppercase">C:</span>
                                               <input type="color" value={slide.titleOutlineColor || '#000000'} onChange={e => onUpdate('titleOutlineColor', e.target.value)} className="w-4 h-4 rounded cursor-pointer border-none p-0 bg-transparent" />
                                           </div>
                                           <div className="flex items-center gap-2">
                                               <span className="text-[8px] text-gray-400 uppercase">Ancho:</span>
                                               <input type="number" step="0.5" min="0.1" max="10" value={slide.titleOutlineWidth || 1} onChange={e => onUpdate('titleOutlineWidth', parseFloat(e.target.value))} className="w-8 bg-transparent border-none py-0.5 text-[10px] text-white focus:outline-none" />
                                           </div>
                                      </div>
                                  )}
                              </div>

                              {/* Subtitle Style Card */}
                              <div className="bg-gray-800/50 p-3 rounded-lg border border-gray-700 space-y-3">
                                  <div className="flex justify-between items-center">
                                      <label className="text-[10px] font-bold text-secondary uppercase tracking-widest">Subtítulo</label>
                                      <div className="flex items-center gap-2">
                                          <input type="color" value={slide.subtitleColor || '#ffffff'} onChange={e => onUpdate('subtitleColor', e.target.value)} className="w-5 h-5 rounded cursor-pointer border-none p-0 bg-transparent" title="Color de fuente" />
                                          <div className="flex items-center bg-gray-950 border border-gray-700 rounded px-1">
                                              <span className="text-[8px] text-gray-500 mr-1">TALLA</span>
                                              <input type="number" value={slide.subtitleSize || 18} onChange={e => onUpdate('subtitleSize', parseInt(e.target.value))} className="w-8 bg-transparent border-none py-0.5 text-[10px] text-white focus:outline-none" />
                                          </div>
                                      </div>
                                  </div>

                                  <select 
                                     value={slide.subtitleFont || 'Inter'} 
                                     onChange={(e) => onUpdate('subtitleFont', e.target.value)}
                                     className="w-full text-[10px] border border-gray-700 rounded py-1 px-2 bg-gray-950 text-white focus:outline-none"
                                  >
                                      {FONT_OPTIONS.map(font => (
                                          <option key={font.value} value={font.value}>{font.label}</option>
                                      ))}
                                  </select>

                                  <div className="flex items-center gap-4 bg-gray-950/50 p-2 rounded border border-gray-700">
                                  <div className="flex items-center gap-1.5 pointer-events-auto">
                                          <input 
                                              type="checkbox" 
                                              id={`subtitle-bold-${slide.id}`}
                                              checked={!!slide.subtitleBold} 
                                              onChange={(e) => onUpdate('subtitleBold', e.target.checked)}
                                              className="h-3.5 w-3.5 accent-primary rounded border-gray-600 bg-gray-800"
                                          />
                                          <label htmlFor={`subtitle-bold-${slide.id}`} className="text-[10px] font-bold text-gray-400 uppercase tracking-widest cursor-pointer">Negrita</label>
                                      </div>
                                      <div className="flex items-center gap-1.5 pointer-events-auto">
                                          <input 
                                              type="checkbox" 
                                              id={`subtitle-highlight-${slide.id}`}
                                              checked={!!slide.subtitleHighlight} 
                                              onChange={(e) => onUpdate('subtitleHighlight', e.target.checked)}
                                              className="h-3.5 w-3.5 accent-primary rounded border-gray-600 bg-gray-800"
                                          />
                                          <label htmlFor={`subtitle-highlight-${slide.id}`} className="text-[10px] font-bold text-gray-400 uppercase tracking-widest cursor-pointer">Resaltado</label>
                                          {slide.subtitleHighlight && (
                                              <input 
                                                  type="color" 
                                                  value={slide.subtitleHighlightColor || '#fbbf24'} 
                                                  onChange={(e) => onUpdate('subtitleHighlightColor', e.target.value)} 
                                                  className="w-3.5 h-3.5 rounded-full cursor-pointer border border-gray-600 p-0 bg-transparent flex-shrink-0" 
                                                  title="Color de resaltado"
                                              />
                                          )}
                                      </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                      <select 
                                         value={slide.subtitleShadow || 'none'} 
                                         onChange={(e) => onUpdate('subtitleShadow', e.target.value)}
                                         className="w-full text-[10px] border border-gray-700 rounded py-1 px-2 bg-gray-950 text-white focus:outline-none"
                                      >
                                          <option value="none">Sin Sombra</option>
                                          <option value="soft">Sombra Suave</option>
                                          <option value="strong">Sombra Fuerte</option>
                                      </select>
                                      <select 
                                         value={slide.subtitleOutline || 'none'} 
                                         onChange={(e) => onUpdate('subtitleOutline', e.target.value)}
                                         className="w-full text-[10px] border border-gray-700 rounded py-1 px-2 bg-gray-950 text-white focus:outline-none"
                                      >
                                          <option value="none">Sin Borde</option>
                                          <option value="light">Borde Claro</option>
                                          <option value="dark">Borde Obscuro</option>
                                          <option value="custom">Personalizado</option>
                                      </select>
                                  </div>

                                  {slide.subtitleOutline === 'custom' && (
                                      <div className="flex items-center justify-between bg-gray-950/50 p-2 rounded border border-gray-700">
                                           <div className="flex items-center gap-2">
                                               <span className="text-[8px] text-gray-400 uppercase">C:</span>
                                               <input type="color" value={slide.subtitleOutlineColor || '#000000'} onChange={e => onUpdate('subtitleOutlineColor', e.target.value)} className="w-4 h-4 rounded cursor-pointer border-none p-0 bg-transparent" />
                                           </div>
                                           <div className="flex items-center gap-2">
                                               <span className="text-[8px] text-gray-400 uppercase">Ancho:</span>
                                               <input type="number" step="0.5" min="0.1" max="10" value={slide.subtitleOutlineWidth || 1} onChange={e => onUpdate('subtitleOutlineWidth', parseFloat(e.target.value))} className="w-8 bg-transparent border-none py-0.5 text-[10px] text-white focus:outline-none" />
                                           </div>
                                      </div>
                                  )}
                              </div>

                              {/* Button Style Card */}
                              {slide.showButton && (
                                  <div className="bg-gray-800/50 p-3 rounded-lg border border-gray-700 flex items-center justify-between">
                                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Colores Botón</label>
                                      <div className="flex gap-4">
                                          <div className="flex items-center gap-1">
                                              <span className="text-[8px] text-gray-500 uppercase">Fondo</span>
                                              <input type="color" value={slide.buttonColor || '#ffffff'} onChange={e => onUpdate('buttonColor', e.target.value)} className="w-5 h-5 rounded cursor-pointer border-none p-0 bg-transparent" />
                                          </div>
                                          <div className="flex items-center gap-1">
                                              <span className="text-[8px] text-gray-500 uppercase">Texto</span>
                                              <input type="color" value={slide.buttonTextColor || '#000000'} onChange={e => onUpdate('buttonTextColor', e.target.value)} className="w-5 h-5 rounded cursor-pointer border-none p-0 bg-transparent" />
                                          </div>
                                      </div>
                                  </div>
                              )}
                          </div>
                     </div>
                 </div>
             </div>
             )}
        </div>
    );
};


// --- MAIN COMPONENT ---

// --- LEADS VIEW COMPONENT ---
const LeadsView: React.FC = () => {
    const [leads, setLeads] = useState<{name: string, phone: string, lastSeen: string}[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchLeads = async () => {
        setLoading(true);
        try {
            // Fetch directly from Firestore for Netlify compatibility
            const { collection, getDocs, orderBy, query, limit } = await import('firebase/firestore');
            const { db } = await import('../firebase');
            
            const messagesRef = collection(db, 'messages');
            const q = query(messagesRef, orderBy('timestamp', 'desc'), limit(1000));
            const snapshot = await getDocs(q);
            
            const leadsMap = new Map();
            snapshot.docs.forEach(doc => {
                const msg = doc.data();
                if (msg.sender && msg.senderPhone && !msg.isAdmin) {
                    // Prevenir duplicados, mantener el más reciente
                    if (!leadsMap.has(msg.senderPhone)) {
                        leadsMap.set(msg.senderPhone, {
                            name: msg.sender,
                            phone: msg.senderPhone,
                            lastSeen: msg.timestamp || new Date().toISOString()
                        });
                    }
                }
            });
            
            setLeads(Array.from(leadsMap.values()));
        } catch (error) {
            console.error('Error fetching leads:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLeads();
    }, []);

    const exportToCSV = () => {
        const headers = ['Nombre', 'Teléfono', 'Última Actividad'];
        const csvContent = [
            headers.join(','),
            ...leads.map(lead => [
                `"${lead.name}"`,
                `"${lead.phone}"`,
                `"${new Date(lead.lastSeen).toLocaleString()}"`
            ].join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `oyentes_buenisima_radio_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-6 animate-fade-in">
            <SectionHeader 
                title="Base de Datos de Oyentes" 
                subtitle="Lista de personas que han participado en el chat con su número de celular." 
                action={
                    <div className="flex space-x-2">
                        <button 
                            onClick={fetchLeads}
                            className="bg-gray-700 text-white px-3 py-2 rounded-lg hover:bg-gray-600 flex items-center transition-colors text-sm"
                        >
                            <RefreshCw size={16} className={`mr-2 ${loading ? 'animate-spin' : ''}`} />
                            Actualizar
                        </button>
                        <button 
                            onClick={exportToCSV}
                            disabled={leads.length === 0}
                            className="bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-500 flex items-center transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Download size={16} className="mr-2" />
                            Exportar CSV
                        </button>
                    </div>
                }
            />

            <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-900/50 border-b border-gray-700">
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Oyente</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Celular / WhatsApp</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Última Actividad</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-700">
                            {loading ? (
                                <tr>
                                    <td colSpan={4} className="px-6 py-12 text-center">
                                        <div className="flex flex-col items-center justify-center text-gray-500">
                                            <Loader2 className="animate-spin mb-2" size={32} />
                                            <p>Cargando oyentes...</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : leads.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="px-6 py-12 text-center">
                                        <div className="flex flex-col items-center justify-center text-gray-500">
                                            <Users size={48} className="mb-4 opacity-20" />
                                            <p className="text-lg font-medium">No hay oyentes registrados aún</p>
                                            <p className="text-sm">Asegúrate de que la opción "Solicitar Celular" esté activa en el Chat.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                leads.map((lead, idx) => (
                                    <tr key={idx} className="hover:bg-gray-700/30 transition-colors">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center">
                                                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold mr-3">
                                                    {lead.name.charAt(0).toUpperCase()}
                                                </div>
                                                <span className="text-white font-medium">{lead.name}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center text-gray-300">
                                                <Phone size={14} className="mr-2 text-green-500" />
                                                {lead.phone}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center text-gray-400 text-sm">
                                                <Calendar size={14} className="mr-2" />
                                                {new Date(lead.lastSeen).toLocaleString()}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <a 
                                                href={`https://wa.me/${lead.phone.replace(/[^0-9]/g, '')}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-green-500 hover:text-green-400 font-bold text-xs flex items-center"
                                            >
                                                Contactar WhatsApp →
                                            </a>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export const AdminPanel: React.FC = () => {
  const { config, updateConfig, logout, isAuthenticated, isConfigLoaded } = useConfig();
  const [formData, setFormData] = useState<SiteConfig>(config);
  
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [adminProgramTab, setAdminProgramTab] = useState<'week' | 'weekend'>('week');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [collapsedItems, setCollapsedItems] = useState<Record<string, boolean>>({});
  const [newsSubTab, setNewsSubTab] = useState<'articles' | 'rss'>('articles');
  const [previewVideo, setPreviewVideo] = useState<{ url: string; title: string } | null>(null);
  const [adminRssArticles, setAdminRssArticles] = useState<any[]>([]);
  const [loadingAdminRss, setLoadingAdminRss] = useState(false);
  const [playerTestMetadata, setPlayerTestMetadata] = useState<{ title: string; artist: string; cover: string } | null>(null);
  const [isTestingMetadata, setIsTestingMetadata] = useState(false);

  const handleTestMetadata = async () => {
    setIsTestingMetadata(true);
    try {
      const streamUrl = formData.general.streamUrl || config.general.streamUrl;
      const res = await fetch(`/api/metadata?url=${encodeURIComponent(streamUrl)}&_t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        setPlayerTestMetadata(data);
      }
    } catch (err) {
      console.warn("Failed to test metadata:", err);
    } finally {
      setIsTestingMetadata(false);
    }
  };

  // --- LIVE PUSH NOTIFICATIONS STATE & HANDLERS ---
  const [pushDraft, setPushDraft] = useState<{
    title: string;
    message: string;
    category: PushCategory;
    badgeText: string;
    imageUrl: string;
    actionLabel: string;
    actionUrl: string;
    playSound: boolean;
    durationSeconds: number;
  }>({
    title: '',
    message: '',
    category: 'live',
    badgeText: '',
    imageUrl: '',
    actionLabel: 'Escuchar Ahora',
    actionUrl: '#hero',
    playSound: true,
    durationSeconds: 18
  });
  const [pushSendStatus, setPushSendStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [pushFeedbackMsg, setPushFeedbackMsg] = useState('');
  const [pushSubscriberCount, setPushSubscriberCount] = useState<number | null>(null);
  const [loadingPushStats, setLoadingPushStats] = useState(false);

  const fetchPushStats = useCallback(async () => {
    setLoadingPushStats(true);
    try {
      const res = await fetch('/api/push/stats', { headers: { Accept: 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (typeof data?.subscriberCount === 'number') {
          setPushSubscriberCount(data.subscriberCount);
        }
      }
    } catch {
      // Ignore on static deploys
    } finally {
      setLoadingPushStats(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'push') {
      fetchPushStats();
    }
  }, [activeTab, fetchPushStats]);

  const handleSendLivePush = async (reemitNotif?: LivePushNotification) => {
    const title = (reemitNotif ? reemitNotif.title : pushDraft.title).trim();
    const message = (reemitNotif ? reemitNotif.message : pushDraft.message).trim();
    if (!title || !message) {
      setPushSendStatus('error');
      setPushFeedbackMsg('Escribe un título y un mensaje antes de enviar.');
      return;
    }

    setPushSendStatus('sending');
    setPushFeedbackMsg('');

    const newPush: LivePushNotification = {
      id: `push-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      message,
      category: reemitNotif ? (reemitNotif.category || 'live') : pushDraft.category,
      badgeText: (reemitNotif ? reemitNotif.badgeText : pushDraft.badgeText)?.trim() || undefined,
      imageUrl: (reemitNotif ? reemitNotif.imageUrl : pushDraft.imageUrl)?.trim() || undefined,
      actionLabel: (reemitNotif ? reemitNotif.actionLabel : pushDraft.actionLabel)?.trim() || undefined,
      actionUrl: (reemitNotif ? reemitNotif.actionUrl : pushDraft.actionUrl)?.trim() || undefined,
      playSound: reemitNotif ? (reemitNotif.playSound !== false) : pushDraft.playSound,
      durationSeconds: reemitNotif ? (reemitNotif.durationSeconds || 18) : pushDraft.durationSeconds,
      sentAt: new Date().toISOString(),
      active: true
    };

    const currentPushCfg = formData.pushNotifications || {
      enabled: true,
      showOptInPrompt: true,
      optInTitle: '¡Activa las Alertas En Vivo!',
      optInSubtitle: 'Entérate al instante de estrenos, concursos, saludos y programas en vivo.',
      optInButtonText: 'Activar Alertas',
      playSound: true,
      defaultDurationSeconds: 18,
      history: []
    };

    const nextHistory = [newPush, ...(currentPushCfg.history || [])].slice(0, 10);
    const nextConfig: SiteConfig = {
      ...formData,
      pushNotifications: {
        ...currentPushCfg,
        enabled: true,
        activeNotification: newPush,
        history: nextHistory
      }
    };

    setFormData(nextConfig);

    // 1. Broadcast via Web Push (VAPID mobile/desktop) + Socket.IO / REST endpoint
    let webPushSummary = '';
    try {
      const pushRes = await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPush)
      });
      const contentType = pushRes.headers.get('content-type') || '';
      if (pushRes.ok && contentType.includes('application/json')) {
        const pushData = await pushRes.json();
        if (pushData?.pushStats) {
          const { sent = 0, totalSubscribers = 0 } = pushData.pushStats;
          setPushSubscriberCount(totalSubscribers);
          webPushSummary = totalSubscribers > 0
            ? ` Web Push entregado a ${sent} de ${totalSubscribers} dispositivo(s) móvil/navegador.`
            : ' (Aún no hay celulares suscritos al Web Push; los visitantes conectados la vieron en pantalla).';
        }
      }
    } catch {
      // Static deploy relies on Firestore sync below
    }

    // 2. Persist immediately to Firestore so every connected browser receives it via onSnapshot
    const ok = await updateConfig(nextConfig);
    if (ok) {
      setPushSendStatus('sent');
      setPushFeedbackMsg(`¡Notificación enviada en vivo!${webPushSummary}`);
      if (!reemitNotif) {
        setPushDraft(prev => ({ ...prev, title: '', message: '' }));
      }
      setTimeout(() => setPushSendStatus('idle'), 5000);
    } else {
      setPushSendStatus('error');
      setPushFeedbackMsg('Se transmitió en vivo, pero hubo un problema al guardar el historial.');
    }
  };

  const handleClearActivePush = async () => {
    const currentPushCfg = formData.pushNotifications;
    if (!currentPushCfg) return;
    const nextConfig: SiteConfig = {
      ...formData,
      pushNotifications: {
        ...currentPushCfg,
        activeNotification: null
      }
    };
    setFormData(nextConfig);
    try {
      await fetch('/api/push', { method: 'DELETE' });
    } catch {
      // Ignore
    }
    await updateConfig(nextConfig);
  };

  const getYouTubeIdAndThumb = (url: string) => {
    if (!url) return { id: null, thumb: null, embedUrl: null };
    const regExp = /^.*(?:(?:youtu\.be\/|v\/|vi\/|u\/\w\/|embed\/|live\/|shorts\/)|(?:(?:watch)?\?v(?:i)?=|\&v(?:i)?=))([^#\&\?]*).*/;
    const match = url.trim().match(regExp);
    if (match && match[1] && match[1].length === 11) {
        return {
            id: match[1],
            thumb: `https://img.youtube.com/vi/${match[1]}/hqdefault.jpg`,
            embedUrl: `https://www.youtube-nocookie.com/embed/${match[1]}?autoplay=1&rel=0&modestbranding=1`
        };
    }
    return { id: null, thumb: null, embedUrl: null };
  };

  const fetchAdminRss = useCallback(async () => {
    const feeds = formData.content.news?.rssFeeds || [];
    if (feeds.length === 0) {
        setAdminRssArticles([]);
        return;
    }
    setLoadingAdminRss(true);
    try {
        const urls = feeds.map(f => encodeURIComponent(f.url)).join(',');
        const response = await fetch(`/api/rss?urls=${urls}`);
        if (response.ok) {
            const data = await response.json();
            setAdminRssArticles(data || []);
        }
    } catch (e) {
        console.error("Admin RSS error", e);
    } finally {
        setLoadingAdminRss(false);
    }
  }, [formData.content.news?.rssFeeds]);

  useEffect(() => {
    if (activeTab === 'news' && newsSubTab === 'rss') {
        fetchAdminRss();
    }
  }, [activeTab, newsSubTab, fetchAdminRss]);

  const loadDefaultTopVideos = () => {
    const defaultVideos = [
      {
        id: uuidv4(),
        title: "Karol G - Si Antes Te Hubiera Conocido",
        url: "https://www.youtube.com/watch?v=MsdYg36mCjU"
      },
      {
        id: uuidv4(),
        title: "Feid, ATL Jacob - LUNA",
        url: "https://www.youtube.com/watch?v=FqG7u_m-qg8"
      },
      {
        id: uuidv4(),
        title: "Manuel Turizo - La Bachata",
        url: "https://www.youtube.com/watch?v=TiM_TFpT_DE"
      },
      {
        id: uuidv4(),
        title: "Shakira, Bizarrap - Bzrp Music Sessions #53",
        url: "https://www.youtube.com/watch?v=CocEMWrm9uc"
      },
      {
        id: uuidv4(),
        title: "Camilo, Carin Leon - Una Vida Pasada",
        url: "https://www.youtube.com/watch?v=8V9Mh78mJ1I"
      }
    ];
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            topVideos: {
                enabled: true,
                title: prev.content.topVideos?.title || "Más viral y comentado",
                description: prev.content.topVideos?.description || "Los vídeos y temas más virales y comentados del momento.",
                videos: defaultVideos,
                history: prev.content.topVideos?.history || [],
                monthlySummaries: prev.content.topVideos?.monthlySummaries || []
            }
        }
    }));
  };

  const loadDefaultNewsArticles = () => {
    const defaultArticles = [
      {
        id: uuidv4(),
        title: "Gran Estreno Musical de la Semana en BUENÍSIMA",
        summary: "Los artistas más sonados del momento presentan sus nuevos sencillos en exclusiva para nuestra audiencia.",
        content: "Esta semana te traemos lo último de la música latina e internacional con los estrenos más esperados. Sintoniza nuestros programas en vivo para conocer todas las entrevistas exclusivas y lanzamientos en primicia.",
        date: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }),
        image: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=1000&auto=format&fit=crop",
        author: "Redacción BUENÍSIMA",
        category: "Música",
        isPublished: true
      },
      {
        id: uuidv4(),
        title: "Conoce la nueva programación y shows en vivo",
        summary: "Descubre todos los horarios, locutores y sorpresas preparadas para esta temporada.",
        content: "Nuestra parrilla de programación se renueva con nuevos segmentos de opinión, música variada, complacencias en vivo a través de nuestro chat interactivo y los mejores podcasts de la radio.",
        date: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }),
        image: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=1000&auto=format&fit=crop",
        author: "Equipo de Producción",
        category: "Estación",
        isPublished: true
      },
      {
        id: uuidv4(),
        title: "Lo más viral en redes sociales y tendencias del momento",
        summary: "Un repaso por las noticias y videos más comentados en el mundo digital.",
        content: "Las redes no se detienen y aquí en BUENÍSIMA te mantenemos al tanto de los videos más virales, tendencias de TikTok y momentos que están dando de qué hablar en todo el mundo.",
        date: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }),
        image: "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=1000&auto=format&fit=crop",
        author: "Tendencias Digitales",
        category: "Entretenimiento",
        isPublished: true
      }
    ];
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            news: {
                title: prev.content.news?.title || "Noticias y Novedades",
                description: prev.content.news?.description || "Mantente al día con lo último en música, espectáculos y entretenimiento.",
                articles: [...defaultArticles, ...(prev.content.news?.articles || [])],
                rssFeeds: prev.content.news?.rssFeeds || [
                    { id: uuidv4(), name: "Billboard Español", url: "https://billboard.com/feed/" }
                ]
            }
        }
    }));
  };

  const toggleCollapse = (id: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      setCollapsedItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const moveArrayItem = <T extends any>(arr: T[], index: number, dir: 'up' | 'down') => {
      const newArr = [...arr];
      if (dir === 'up' && index > 0) {
          [newArr[index], newArr[index - 1]] = [newArr[index - 1], newArr[index]];
      } else if (dir === 'down' && index < newArr.length - 1) {
          [newArr[index], newArr[index + 1]] = [newArr[index + 1], newArr[index]];
      }
      return newArr;
  };

  // Sync state if config changes externally (e.g. reset)
  // We use a ref to prevent overwriting unsaved changes if we receive a stale snapshot
  const lastSavedConfigRef = React.useRef<string>(JSON.stringify(config));
  
  useEffect(() => {
    const configStr = JSON.stringify(config);
    const currentDataStr = JSON.stringify(formData);
    
    if (configStr !== lastSavedConfigRef.current) {
        if (currentDataStr === lastSavedConfigRef.current || !isConfigLoaded) {
            setFormData(config);
            lastSavedConfigRef.current = configStr;
        }
    }
  }, [config, isConfigLoaded]);

  if (!isAuthenticated) {
    window.location.hash = '#/login';
    return null;
  }

  const handleSave = async () => {
    setSaveStatus('saving');
    try {
        const success = await updateConfig(formData);
        if (success) {
            lastSavedConfigRef.current = JSON.stringify(formData);
            setSaveStatus('saved');
            setTimeout(() => setSaveStatus('idle'), 2500);
        } else {
            setSaveStatus('error');
            setTimeout(() => setSaveStatus('idle'), 3000);
        }
    } catch (e) {
        console.error(e);
        setSaveStatus('error');
        setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  const handleLogout = () => {
    logout();
    window.location.hash = ''; // Clear hash to go to root
  };

  const handleExportBackup = () => {
    try {
      const jsonStr = JSON.stringify(formData, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', url);
      downloadAnchor.setAttribute('download', `buenisima_backup_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error al exportar backup:', err);
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], 'UTF-8');
      fileReader.onload = async (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          if (parsed && typeof parsed === 'object' && (parsed.general || parsed.appearance || parsed.content)) {
            setFormData(parsed);
            await updateConfig(parsed);
            alert('¡Copia de seguridad restaurada correctamente! Tus imágenes y cambios han sido aplicados.');
          } else {
            alert('El archivo seleccionado no contiene un formato de configuración válido.');
          }
        } catch (parseError) {
          alert('Error al leer el archivo JSON de copia de seguridad.');
        }
      };
    }
  };

  const handleViewSite = () => {
    window.location.hash = ''; // Clear hash to go to root
  };

  // --- CONTENT HANDLERS ---
  const addSlide = () => {
    const newSlide: HeroSlide = {
        id: `slide-${Date.now()}`,
        title: "Nuevo Título",
        subtitle: "Nuevo Subtítulo",
        image: "https://picsum.photos/1900/600",
        alignment: 'center',
        titleColor: '#ffffff',
        titleSize: 48,
        titleShadow: 'strong',
        titleOutline: 'none',
        subtitleColor: '#ffffff',
        subtitleSize: 18,
        subtitleShadow: 'soft',
        subtitleOutline: 'none',
        showButton: true,
        buttonText: "Más Información",
        buttonLink: "#",
        buttonColor: formData.appearance.secondaryColor,
        buttonTextColor: formData.appearance.primaryColor
    };
    setFormData(prev => ({...prev, content: {...prev.content, hero: [...prev.content.hero, newSlide]}}));
  };

  const removeSlide = (id: string) => {
    if (formData.content.hero.length <= 1) {
        alert("Debes tener al menos un slide.");
        return;
    }
    setFormData(prev => ({...prev, content: {...prev.content, hero: prev.content.hero.filter(slide => slide.id !== id)}}));
  };

  const updateSlide = (id: string, field: keyof HeroSlide, value: any) => {
    setFormData(prev => ({...prev, content: {...prev.content, hero: prev.content.hero.map(slide => slide.id === id ? { ...slide, [field]: value } : slide)}}));
  };

  const addEpisode = () => {
      const newEp: PodcastEpisode = {
          id: `ep-${Date.now()}`,
          title: "Nuevo Episodio",
          date: new Date().toLocaleDateString(),
          image: "https://picsum.photos/400/250",
          videoUrl: ""
      };
      setFormData(prev => ({...prev, content: {...prev.content, podcast: {...prev.content.podcast, episodes: [newEp, ...prev.content.podcast.episodes]}}}));
  };

  const removeEpisode = (id: string) => {
      setFormData(prev => ({...prev, content: {...prev.content, podcast: {...prev.content.podcast, episodes: prev.content.podcast.episodes.filter(e => e.id !== id)}}}));
  };

  const updateEpisode = (id: string, field: keyof PodcastEpisode, value: string) => {
    setFormData(prev => ({...prev, content: {...prev.content, podcast: {...prev.content.podcast, episodes: prev.content.podcast.episodes.map(e => e.id === id ? { ...e, [field]: value } : e)}}}));
  };

  const addGalleryItem = () => {
    const newItem: GalleryItem = {
        id: `gal-${Date.now()}`,
        url: "",
        type: 'image',
        format: 'landscape',
        caption: ""
    };
    setFormData(prev => ({...prev, content: {...prev.content, gallery: {...prev.content.gallery, images: [newItem, ...prev.content.gallery.images]}}}));
  };

  const removeGalleryItem = (id: string) => {
    setFormData(prev => ({...prev, content: {...prev.content, gallery: {...prev.content.gallery, images: prev.content.gallery.images.filter(img => img.id !== id)}}}));
  };

  const moveGalleryItem = (index: number, direction: 'up' | 'down') => {
      setFormData(prev => {
          const newImages = [...prev.content.gallery.images];
          if (direction === 'up' && index > 0) {
              [newImages[index - 1], newImages[index]] = [newImages[index], newImages[index - 1]];
          } else if (direction === 'down' && index < newImages.length - 1) {
              [newImages[index + 1], newImages[index]] = [newImages[index], newImages[index + 1]];
          }
          return {
              ...prev,
              content: {
                  ...prev.content,
                  gallery: {
                      ...prev.content.gallery,
                      images: newImages
                  }
              }
          };
      });
  };

  const updateGalleryItem = (id: string, field: keyof GalleryItem, value: any) => {
    setFormData(prev => ({...prev, content: {...prev.content, gallery: {...prev.content.gallery, images: prev.content.gallery.images.map(img => img.id === id ? { ...img, [field]: value } : img)}}}));
  };

  const updateNavItem = (id: string, field: string, value: any) => {
    setFormData(prev => {
        const updateRec = (items: NavItemConfig[]): NavItemConfig[] => {
            return items.map(item => {
                if (item.id === id) return { ...item, [field]: value };
                if (item.children) return { ...item, children: updateRec(item.children) };
                return item;
            });
        };
        return {
            ...prev,
            navigation: {
                ...prev.navigation,
                items: updateRec(prev.navigation.items || [])
            }
        };
    });
  };

  const removeNavItem = (id: string) => {
    setFormData(prev => {
        const removeRec = (items: NavItemConfig[]): NavItemConfig[] => {
            return items.filter(item => item.id !== id).map(item => ({
                ...item,
                children: item.children ? removeRec(item.children) : undefined
            }));
        };
        return {
            ...prev,
            navigation: {
                ...prev.navigation,
                items: removeRec(prev.navigation.items || [])
            }
        };
    });
  };

  const addNavItem = (parentId?: string) => {
      const newItem: NavItemConfig = {
          id: uuidv4(),
          label: "Nueva Sección",
          visible: true,
          link: "#"
      };
      
      setFormData(prev => {
          if (!parentId) {
              return {
                  ...prev,
                  navigation: {
                      ...prev.navigation,
                      items: [...(prev.navigation.items || []), newItem]
                  }
              };
          }
          
          const addRec = (items: NavItemConfig[]): NavItemConfig[] => {
              return items.map(item => {
                  if (item.id === parentId) {
                      return {
                          ...item,
                          children: [...(item.children || []), newItem]
                      };
                  }
                  if (item.children) {
                      return { ...item, children: addRec(item.children) };
                  }
                  return item;
              });
          };
          
          return {
              ...prev,
              navigation: {
                  ...prev.navigation,
                  items: addRec(prev.navigation.items || [])
              }
          };
      });
  };

  const moveNavItem = (id: string, direction: 'up' | 'down') => {
      setFormData(prev => {
          const moveRec = (items: NavItemConfig[]): NavItemConfig[] => {
              const idx = items.findIndex(item => item.id === id);
              if (idx !== -1) {
                  const newItems = [...items];
                  if (direction === 'up' && idx > 0) {
                      [newItems[idx], newItems[idx - 1]] = [newItems[idx - 1], newItems[idx]];
                  } else if (direction === 'down' && idx < newItems.length - 1) {
                      [newItems[idx], newItems[idx + 1]] = [newItems[idx + 1], newItems[idx]];
                  }
                  return newItems;
              }
              return items.map(item => ({
                  ...item,
                  children: item.children ? moveRec(item.children) : undefined
              }));
          };
          return {
              ...prev,
              navigation: {
                  ...prev.navigation,
                  items: moveRec(prev.navigation.items || [])
              }
          };
      });
  };

  const addProgram = () => {
    const newProg = {
      id: `prog-${Date.now()}`,
      title: "Nuevo Programa",
      description: "Descripción del programa",
      schedule: "Horario",
      announcerImage: ""
    };
    setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, programs: [...(prev.content.program.programs || []), newProg]}}}));
  };

  const removeProgram = (id: string) => {
    setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, programs: prev.content.program.programs.filter(p => p.id !== id)}}}));
  };

  const updateProgram = (id: string, field: string, value: any) => {
    setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, programs: prev.content.program.programs.map(p => p.id === id ? { ...p, [field]: value } : p)}}}));
  };

  const updateProgramSocialLink = (id: string, network: string, value: string, isWeekend: boolean) => {
    setFormData(prev => {
      const list = isWeekend ? (prev.content.program.weekendPrograms || []) : prev.content.program.programs;
      const updated = list.map(p => {
        if (p.id === id) {
          return {
            ...p,
            socialLinks: {
              ...(p.socialLinks || {}),
              [network]: value
            }
          };
        }
        return p;
      });
      return {
        ...prev,
        content: {
          ...prev.content,
          program: {
            ...prev.content.program,
            [isWeekend ? 'weekendPrograms' : 'programs']: updated
          }
        }
      };
    });
  };

  const addWeekendProgram = () => {
    const newProg = {
      id: `weekend-${Date.now()}`,
      title: "Nuevo Programa Fin de Semana",
      description: "Descripción del programa",
      schedule: "Sábados y Domingos",
      announcerImage: ""
    };
    setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, weekendPrograms: [...(prev.content.program.weekendPrograms || []), newProg]}}}));
  };

  const removeWeekendProgram = (id: string) => {
    setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, weekendPrograms: (prev.content.program.weekendPrograms || []).filter(p => p.id !== id)}}}));
  };

  const updateWeekendProgram = (id: string, field: string, value: any) => {
    setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, weekendPrograms: (prev.content.program.weekendPrograms || []).map(p => p.id === id ? { ...p, [field]: value } : p)}}}));
  };

  const addProgramEpisode = (programId: string, isWeekend: boolean) => {
      const newEp = { id: `pep-${Date.now()}`, title: "Nuevo Episodio", date: new Date().toISOString().split('T')[0], audioUrl: "" };
      setFormData(prev => {
          const list = isWeekend ? (prev.content.program.weekendPrograms || []) : prev.content.program.programs;
          const updated = list.map(p => {
              if (p.id === programId) {
                  return { ...p, episodes: [...(p.episodes || []), newEp] };
              }
              return p;
          });
          return {
              ...prev,
              content: {
                  ...prev.content,
                  program: {
                      ...prev.content.program,
                      [isWeekend ? 'weekendPrograms' : 'programs']: updated
                  }
              }
          };
      });
  };

  const removeProgramEpisode = (programId: string, episodeId: string, isWeekend: boolean) => {
      setFormData(prev => {
          const list = isWeekend ? (prev.content.program.weekendPrograms || []) : prev.content.program.programs;
          const updated = list.map(p => {
              if (p.id === programId) {
                  return { ...p, episodes: (p.episodes || []).filter(e => e.id !== episodeId) };
              }
              return p;
          });
          return {
              ...prev,
              content: {
                  ...prev.content,
                  program: {
                      ...prev.content.program,
                      [isWeekend ? 'weekendPrograms' : 'programs']: updated
                  }
              }
          };
      });
  };

  const updateProgramEpisode = (programId: string, episodeId: string, field: string, value: string, isWeekend: boolean) => {
      setFormData(prev => {
          const list = isWeekend ? (prev.content.program.weekendPrograms || []) : prev.content.program.programs;
          const updated = list.map(p => {
              if (p.id === programId) {
                  return { ...p, episodes: (p.episodes || []).map(e => e.id === episodeId ? { ...e, [field]: value } : e) };
              }
              return p;
          });
          return {
              ...prev,
              content: {
                  ...prev.content,
                  program: {
                      ...prev.content.program,
                      [isWeekend ? 'weekendPrograms' : 'programs']: updated
                  }
              }
          };
      });
  };

  const addRibbon = () => {
    const newRibbon: any = {
      id: `ribbon-${Date.now()}`,
      text: "Nuevo mensaje del cintillo",
      fontFamily: "Inter",
      fontSize: 16,
      textColor: "#ffffff",
      backgroundColor: formData.appearance.secondaryColor,
      speed: 20,
      visible: true
    };
    setFormData(prev => ({...prev, content: {...prev.content, ribbons: [...(prev.content.ribbons || []), newRibbon]}}));
  };

  const removeRibbon = (id: string) => {
    setFormData(prev => ({...prev, content: {...prev.content, ribbons: prev.content.ribbons.filter(r => r.id !== id)}}));
  };

  const updateRibbon = (id: string, field: string, value: any) => {
    setFormData(prev => ({...prev, content: {...prev.content, ribbons: prev.content.ribbons.map(r => r.id === id ? { ...r, [field]: value } : r)}}));
  };

  // --- CLIENTS HANDLERS ---
  const addClient = () => {
    const newClient: Client = {
      id: `client-${Date.now()}`,
      name: "Nuevo Cliente",
      bannerUrl: "",
      whatsapp: "",
      instagram: "",
      tiktok: "",
      website: "",
      address: "",
      mapUrl: "",
      productImages: []
    };
    setFormData(prev => ({
      ...prev,
      content: {
        ...prev.content,
        clients: [...(prev.content.clients || []), newClient]
      }
    }));
  };

  const removeClient = (id: string) => {
    setFormData(prev => ({
      ...prev,
      content: {
        ...prev.content,
        clients: (prev.content.clients || []).filter(c => c.id !== id)
      }
    }));
  };

  const updateClient = (id: string, field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      content: {
        ...prev.content,
        clients: (prev.content.clients || []).map(c => c.id === id ? { ...c, [field]: value } : c)
      }
    }));
  };

  // --- NEWS HANDLERS ---
  const addNewsArticle = () => {
    const newArticle = {
        id: uuidv4(),
        title: "Nueva Noticia",
        summary: "Breve resumen de la noticia...",
        content: "Contenido completo aquí...",
        date: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }),
        image: "https://images.unsplash.com/photo-1504711434969-e33886168f5c?q=80&w=1000&auto=format&fit=crop",
        author: formData.content.chat.adminName || "Admin",
        category: "General",
        isPublished: true
    };
    
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            news: {
                title: prev.content.news?.title || "Noticias",
                description: prev.content.news?.description || "Mantente informado.",
                articles: [newArticle, ...(prev.content.news?.articles || [])]
            }
        }
    }));
  };

  const removeNewsArticle = (id: string) => {
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            news: prev.content.news ? {
                ...prev.content.news,
                articles: (prev.content.news.articles || []).filter(a => a.id !== id)
            } : undefined
        }
    }));
  };

  const updateNewsArticle = (id: string, field: string, value: any) => {
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            news: prev.content.news ? {
                ...prev.content.news,
                articles: (prev.content.news.articles || []).map(a => a.id === id ? { ...a, [field]: value } : a)
            } : undefined
        }
    }));
  };

  const addRssFeed = () => {
    const newFeed = {
        id: uuidv4(),
        name: "Nuevo Portal",
        url: ""
    };
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            news: {
                title: prev.content.news?.title || "Noticias",
                description: prev.content.news?.description || "Mantente informado.",
                articles: prev.content.news?.articles || [],
                rssFeeds: [newFeed, ...(prev.content.news?.rssFeeds || [])]
            }
        }
    }));
  };

  const removeRssFeed = (id: string) => {
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            news: prev.content.news ? {
                ...prev.content.news,
                rssFeeds: (prev.content.news.rssFeeds || []).filter(f => f.id !== id)
            } : undefined
        }
    }));
  };

  const updateRssFeed = (id: string, field: string, value: string) => {
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            news: prev.content.news ? {
                ...prev.content.news,
                rssFeeds: (prev.content.news.rssFeeds || []).map(f => f.id === id ? { ...f, [field]: value } : f)
            } : undefined
        }
    }));
  };

  const addTopVideo = () => {
    const newVideo = { id: uuidv4(), title: "Nuevo Video", url: "" };
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            topVideos: {
                enabled: prev.content.topVideos?.enabled ?? true,
                title: prev.content.topVideos?.title || "Más viral y comentado",
                description: prev.content.topVideos?.description || "Los vídeos y temas más virales y comentados del momento.",
                videos: [...(prev.content.topVideos?.videos || []), newVideo],
                history: prev.content.topVideos?.history || [],
                monthlySummaries: prev.content.topVideos?.monthlySummaries || []
            }
        }
    }));
  };

  const removeTopVideo = (id: string) => {
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            topVideos: prev.content.topVideos ? {
                ...prev.content.topVideos,
                videos: (prev.content.topVideos.videos || []).filter(v => v.id !== id)
            } : undefined
        }
    }));
  };

  const updateTopVideo = (id: string, field: string, value: string) => {
    setFormData(prev => ({
        ...prev,
        content: {
            ...prev.content,
            topVideos: prev.content.topVideos ? {
                ...prev.content.topVideos,
                videos: (prev.content.topVideos.videos || []).map(v => v.id === id ? { ...v, [field]: value } : v)
            } : undefined
        }
    }));
  };

  const addWeeklyList = () => {
      const newList = {
          id: uuidv4(),
          date: `Semana ${new Date().toLocaleDateString()}`,
          videos: []
      };
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  history: [newList, ...(prev.content.topVideos?.history || [])]
              }
          }
      }));
  };

  const removeWeeklyList = (id: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  history: (prev.content.topVideos?.history || []).filter(h => h.id !== id)
              }
          }
      }));
  };
  
  const updateWeeklyList = (id: string, field: string, value: any) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  history: (prev.content.topVideos?.history || []).map(h => h.id === id ? { ...h, [field]: value } : h)
              }
          }
      }));
  };

  const addVideoToWeeklyList = (listId: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  history: (prev.content.topVideos?.history || []).map(h => {
                      if (h.id === listId) {
                          return { ...h, videos: [...h.videos, { id: uuidv4(), title: 'Nuevo Video Historico', url: '' }] };
                      }
                      return h;
                  })
              }
          }
      }));
  };

  const removeVideoFromWeeklyList = (listId: string, videoId: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  history: (prev.content.topVideos?.history || []).map(h => {
                      if (h.id === listId) {
                          return { ...h, videos: h.videos.filter(v => v.id !== videoId) };
                      }
                      return h;
                  })
              }
          }
      }));
  };

  const updateVideoInWeeklyList = (listId: string, videoId: string, field: string, value: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  history: (prev.content.topVideos?.history || []).map(h => {
                      if (h.id === listId) {
                          return { ...h, videos: h.videos.map(v => v.id === videoId ? { ...v, [field]: value } : v) };
                      }
                      return h;
                  })
              }
          }
      }));
  };

  const addMonthlySummary = () => {
      const newSummary = {
          id: uuidv4(),
          month: `Mes de ${new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}`,
          summaryText: "Resumen del mes...",
          videos: []
      };
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  monthlySummaries: [newSummary, ...(prev.content.topVideos?.monthlySummaries || [])]
              }
          }
      }));
  };

  const removeMonthlySummary = (id: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  monthlySummaries: (prev.content.topVideos?.monthlySummaries || []).filter(ms => ms.id !== id)
              }
          }
      }));
  };

  const updateMonthlySummary = (id: string, field: string, value: any) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  monthlySummaries: (prev.content.topVideos?.monthlySummaries || []).map(ms => ms.id === id ? { ...ms, [field]: value } : ms)
              }
          }
      }));
  };

  const addVideoToMonthlySummary = (summaryId: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  monthlySummaries: (prev.content.topVideos?.monthlySummaries || []).map(ms => {
                      if (ms.id === summaryId) {
                          return { ...ms, videos: [...ms.videos, { id: uuidv4(), title: 'Video del mes', url: '' }] };
                      }
                      return ms;
                  })
              }
          }
      }));
  };

  const removeVideoFromMonthlySummary = (summaryId: string, videoId: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  monthlySummaries: (prev.content.topVideos?.monthlySummaries || []).map(ms => {
                      if (ms.id === summaryId) {
                          return { ...ms, videos: ms.videos.filter(v => v.id !== videoId) };
                      }
                      return ms;
                  })
              }
          }
      }));
  };

  const updateVideoInMonthlySummary = (summaryId: string, videoId: string, field: string, value: string) => {
      setFormData(prev => ({
          ...prev,
          content: {
              ...prev.content,
              topVideos: {
                  ...prev.content.topVideos!,
                  monthlySummaries: (prev.content.topVideos?.monthlySummaries || []).map(ms => {
                      if (ms.id === summaryId) {
                          return { ...ms, videos: ms.videos.map(v => v.id === videoId ? { ...v, [field]: value } : v) };
                      }
                      return ms;
                  })
              }
          }
      }));
  };

  const addClientProductImage = (clientId: string, imageUrl: string) => {
    setFormData(prev => ({
      ...prev,
      content: {
        ...prev.content,
        clients: (prev.content.clients || []).map(c => 
          c.id === clientId ? { ...c, productImages: [...c.productImages, imageUrl] } : c
        )
      }
    }));
  };

  const removeClientProductImage = (clientId: string, index: number) => {
    setFormData(prev => ({
      ...prev,
      content: {
        ...prev.content,
        clients: (prev.content.clients || []).map(c => 
          c.id === clientId ? { ...c, productImages: c.productImages.filter((_, i) => i !== index) } : c
        )
      }
    }));
  };

  const SaveAction = () => (
      <div className="mt-8 pt-6 border-t border-gray-700 flex justify-end">
          <button 
                onClick={handleSave}
                disabled={saveStatus === 'saving'}
                className={`flex items-center space-x-2 px-6 py-3 rounded-lg text-white font-bold transition-all shadow-md transform active:scale-95 ${
                    saveStatus === 'saved' 
                    ? 'bg-green-600 hover:bg-green-700' 
                    : saveStatus === 'error' ? 'bg-red-600 hover:bg-red-700'
                    : saveStatus === 'saving' ? 'bg-gray-600 cursor-wait' : 'bg-primary hover:bg-purple-900 hover:scale-105'
                }`}
            >
                {saveStatus === 'saving' ? (<><span>Guardando...</span></>) : 
                 saveStatus === 'saved' ? (<><Save size={18} /><span>Guardado!</span></>) : 
                 saveStatus === 'error' ? (<><AlertTriangle size={18} /><span>Error de Espacio</span></>) : 
                 (<><Save size={18} /><span>Guardar Cambios</span></>)}
            </button>
      </div>
  );

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col relative w-full">
      
      {/* Top Header */}
      <header className="bg-gray-900 border-b border-gray-800 flex items-center justify-between px-6 py-4 shadow-md z-30 sticky top-0 w-full">
        <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-primary to-purple-800 rounded-xl flex items-center justify-center text-white font-bold text-2xl shadow-lg shadow-purple-900/30">
                {formData.general.stationName.substring(0,1)}
            </div>
            <div>
                <span className="block font-bold text-white text-lg lg:text-xl tracking-tight">Panel de Administración</span>
                <span className="block text-sm text-gray-500">v1.3.0 - BUENÍSIMA</span>
            </div>
        </div>
        
        <div className="flex items-center space-x-3 sm:space-x-4">
             <button onClick={handleViewSite} className="hidden md:block text-sm font-bold text-gray-400 hover:text-white transition-colors">
                Ver Sitio Público &rarr;
             </button>
             <button 
                onClick={handleExportBackup}
                className="hidden sm:flex items-center space-x-2 bg-gray-800 hover:bg-gray-700 text-gray-200 hover:text-white px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all border border-gray-700 hover:border-gray-600 shadow-sm"
                title="Descargar copia de seguridad con todos tus cambios e imágenes"
             >
                <Download size={16} className="text-secondary" />
                <span>Descargar Copia JSON</span>
             </button>
             <button onClick={handleLogout} className="flex items-center space-x-2 text-red-400 hover:text-red-300 hover:bg-red-900/30 px-3 py-2 rounded-lg transition-colors" title="Cerrar Sesión">
                <LogOut size={20} />
             </button>
             <button 
                onClick={handleSave}
                disabled={saveStatus === 'saving'}
                className={`flex items-center px-6 py-3 rounded-xl font-bold text-white transition-all shadow-lg ${
                    saveStatus === 'saving' ? 'bg-gray-700 cursor-not-allowed' :
                    saveStatus === 'saved' ? 'bg-green-600 shadow-green-900/50' :
                    saveStatus === 'error' ? 'bg-red-600 shadow-red-900/50' :
                    'bg-primary hover:bg-primary/90 shadow-primary/30 hover:scale-105'
                }`}
            >
                {saveStatus === 'saving' ? <Loader2 size={20} className="animate-spin md:mr-2" /> : 
                 saveStatus === 'saved' ? <Layout size={20} className="md:mr-2" /> : 
                 <Save size={20} className="md:mr-2" />}
                <span className="hidden md:inline">
                    {saveStatus === 'saving' ? 'Guardando...' : saveStatus === 'saved' ? '¡Guardado!' : 'Guardar Cambios'}
                </span>
            </button>
        </div>
      </header>
      
      {/* Horizontal Tabs Navigation */}
      <nav className="bg-gray-900/95 backdrop-blur-md border-b border-gray-800 flex overflow-x-auto custom-scrollbar px-6 py-3 space-x-3 z-20 sticky top-[80px] w-full">
          <TabButton id="dashboard" activeTab={activeTab} onClick={setActiveTab} icon={BarChart3} label="Dashboard" />
          <TabButton id="appearance" activeTab={activeTab} onClick={setActiveTab} icon={Layout} label="Apariencia" />
          <TabButton id="seasonal" activeTab={activeTab} onClick={setActiveTab} icon={Sparkles} label="Fondos y Temporadas" />
          <TabButton id="player" activeTab={activeTab} onClick={setActiveTab} icon={Volume2} label="Reproductor" />
          <TabButton id="songinsights" activeTab={activeTab} onClick={setActiveTab} icon={BookOpen} label="Info Canción" />
          <TabButton id="visualizer" activeTab={activeTab} onClick={setActiveTab} icon={Activity} label="Visualizadores" />
          <TabButton id="header" activeTab={activeTab} onClick={setActiveTab} icon={Compass} label="Menú" />
          <TabButton id="layout" activeTab={activeTab} onClick={setActiveTab} icon={ListOrdered} label="Orden de Secciones" />
          <TabButton id="sections" activeTab={activeTab} onClick={setActiveTab} icon={Grid} label="Estructura Menú" />
          <TabButton id="hero" activeTab={activeTab} onClick={setActiveTab} icon={Home} label="Banner" />
          <TabButton id="advertising" activeTab={activeTab} onClick={setActiveTab} icon={RectangleVertical} label="Publicidad Lateral" />
          <TabButton id="songrequest" activeTab={activeTab} onClick={setActiveTab} icon={MessageCircle} label="Pedidos WhatsApp" />
          <TabButton id="push" activeTab={activeTab} onClick={setActiveTab} icon={Bell} label="Push En Vivo" />
          <TabButton id="ribbon" activeTab={activeTab} onClick={setActiveTab} icon={Type} label="Cintillos" />
          <TabButton id="topvideos" activeTab={activeTab} onClick={setActiveTab} icon={PlayCircle} label="Más Viral y Comentado" />
          <TabButton id="podcast" activeTab={activeTab} onClick={setActiveTab} icon={Mic2} label="Podcast" />
          <TabButton id="program" activeTab={activeTab} onClick={setActiveTab} icon={Calendar} label="Program" />
          <TabButton id="gallery" activeTab={activeTab} onClick={setActiveTab} icon={Grid} label="Galería" />
          <TabButton id="clients" activeTab={activeTab} onClick={setActiveTab} icon={Users} label="Aliados" />
          <TabButton id="news" activeTab={activeTab} onClick={setActiveTab} icon={Newspaper} label="Noticias" />
          <TabButton id="chat" activeTab={activeTab} onClick={setActiveTab} icon={MessageSquare} label="Chat" />
          <TabButton id="leads" activeTab={activeTab} onClick={setActiveTab} icon={Users} label="Oyentes" />
          <TabButton id="general" activeTab={activeTab} onClick={setActiveTab} icon={Radio} label="Footer" />
          <TabButton id="database" activeTab={activeTab} onClick={setActiveTab} icon={Database} label="Copias y Respaldo" />
          <TabButton id="auth" activeTab={activeTab} onClick={setActiveTab} icon={Lock} label="Acceso" />
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 w-full bg-gray-950 p-4 lg:p-8 mb-20">
        <div className="w-full bg-gray-900/50 backdrop-blur-sm rounded-3xl shadow-2xl border border-gray-800 p-6 xl:p-12 min-h-full">
            
            {activeTab === 'dashboard' && <ListenerTrendsDashboard />}

            {activeTab === 'appearance' && (
              <div className="space-y-6 animate-fade-in">
                 <SectionHeader title="Apariencia y Marca" subtitle="Personaliza los colores y fuentes de tu sitio web." />
                 <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
                    <InputGroup label="Color Primario (Dominante)">
                        <div className="flex space-x-2">
                            <input type="color" value={formData.appearance.primaryColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, primaryColor: e.target.value}}))} className="h-11 w-20 rounded-lg cursor-pointer border border-gray-600 bg-transparent" />
                            <input type="text" value={formData.appearance.primaryColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, primaryColor: e.target.value}}))} className="flex-1 bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg uppercase" />
                        </div>
                    </InputGroup>
                    <InputGroup label="Color Secundario (Acentos)">
                        <div className="flex space-x-2">
                            <input type="color" value={formData.appearance.secondaryColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, secondaryColor: e.target.value}}))} className="h-11 w-20 rounded-lg cursor-pointer border border-gray-600 bg-transparent" />
                            <input type="text" value={formData.appearance.secondaryColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, secondaryColor: e.target.value}}))} className="flex-1 bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg uppercase" />
                        </div>
                    </InputGroup>
                     <InputGroup label="Color de Títulos">
                        <div className="flex space-x-2">
                            <input type="color" value={formData.appearance.headingColor || formData.appearance.primaryColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, headingColor: e.target.value}}))} className="h-11 w-20 rounded-lg cursor-pointer border border-gray-600 bg-transparent" />
                            <input type="text" value={formData.appearance.headingColor || formData.appearance.primaryColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, headingColor: e.target.value}}))} className="flex-1 bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg uppercase" />
                        </div>
                    </InputGroup>
                     <InputGroup label="Color de Texto General">
                        <div className="flex space-x-2">
                            <input type="color" value={formData.appearance.textColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, textColor: e.target.value}}))} className="h-11 w-20 rounded-lg cursor-pointer border border-gray-600 bg-transparent" />
                            <input type="text" value={formData.appearance.textColor} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, textColor: e.target.value}}))} className="flex-1 bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg uppercase" />
                        </div>
                    </InputGroup>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <InputGroup label="Fuente de Títulos">
                        <select value={formData.appearance.headingFont} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, headingFont: e.target.value as FontFamily}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg">
                            {FONT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                        </select>
                    </InputGroup>
                    <InputGroup label="Fuente de Cuerpo">
                        <select value={formData.appearance.bodyFont} onChange={e => setFormData(prev => ({...prev, appearance: {...prev.appearance, bodyFont: e.target.value as FontFamily}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg">
                             {FONT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                        </select>
                    </InputGroup>
                  </div>

                  {/* Modo App Real vs Versión Web */}
                  <div className="bg-gray-800/70 border border-gray-700 rounded-2xl p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-xl bg-secondary/20 text-secondary flex-shrink-0">
                          <Smartphone size={22} />
                        </div>
                        <div>
                          <h4 className="text-white font-bold text-sm sm:text-base">Modo App Real vs. Versión Web</h4>
                          <p className="text-xs text-gray-400 mt-0.5">
                            Permite a los visitantes transformar la radio en una interfaz tipo aplicación nativa con un botón o volver a la versión web clásica sin cortar el audio en vivo.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-2">
                          Vista Predeterminada al Entrar
                        </label>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setFormData(prev => ({
                                ...prev,
                                appearance: { ...prev.appearance, defaultViewMode: 'web' },
                              }))
                            }
                            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                              (formData.appearance.defaultViewMode || 'web') === 'web'
                                ? 'bg-secondary text-primary border-secondary shadow-md'
                                : 'bg-gray-900 text-gray-300 border-gray-700 hover:border-gray-500'
                            }`}
                          >
                            <Globe size={15} />
                            <span>Versión Web</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFormData(prev => ({
                                ...prev,
                                appearance: { ...prev.appearance, defaultViewMode: 'app' },
                              }))
                            }
                            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                              formData.appearance.defaultViewMode === 'app'
                                ? 'bg-secondary text-primary border-secondary shadow-md'
                                : 'bg-gray-900 text-gray-300 border-gray-700 hover:border-gray-500'
                            }`}
                          >
                            <Smartphone size={15} />
                            <span>Modo App Real</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between bg-gray-900/70 border border-gray-700 rounded-xl p-4">
                        <div className="pr-3">
                          <div className="text-xs font-bold text-white">Mostrar botón "Modo App / Versión Web"</div>
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            Permite al oyente cambiar entre Web y App cuando quiera.
                          </div>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                          <input
                            type="checkbox"
                            checked={formData.appearance.showViewModeToggle !== false}
                            onChange={e =>
                              setFormData(prev => ({
                                ...prev,
                                appearance: { ...prev.appearance, showViewModeToggle: e.target.checked },
                              }))
                            }
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Quick link to Fondos, Temporadas y Efectos */}
                  <div className="bg-gradient-to-r from-indigo-950/60 via-purple-950/50 to-gray-900 border border-purple-500/30 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-300 flex-shrink-0">
                        <Sparkles size={22} />
                      </div>
                      <div>
                        <h4 className="text-white font-bold text-sm sm:text-base">Fondos Personalizados, Temporadas del Año y Efectos Visuales</h4>
                        <p className="text-xs text-gray-300 mt-0.5">
                          Cambia el fondo de toda la web (Navidad, Año Nuevo, Verano, o Cambio Libre) y activa múltiples efectos animados como nieve, luces, confeti o fuegos artificiales.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('seasonal')}
                      className="px-4 py-2.5 rounded-xl bg-secondary text-primary font-black text-xs sm:text-sm hover:bg-yellow-400 transition-all shadow-lg flex items-center gap-2 flex-shrink-0"
                    >
                      <Palette size={16} />
                      <span>Configurar Fondos y Temporadas</span>
                    </button>
                  </div>

                  <SaveAction />
               </div>
             )}

             {activeTab === 'seasonal' && (() => {
               const currentSeasonal: SeasonalBackgroundConfig = formData.appearance.seasonal || {
                 enabled: false,
                 season: 'default',
                 backgroundType: 'theme',
                 backgroundColor: '#030712',
                 gradientStart: '#071b16',
                 gradientEnd: '#2a080e',
                 gradientDirection: '135deg',
                 backgroundImageUrl: '',
                 backgroundFixed: true,
                 overlayOpacity: 0.4,
                 overlayColor: '#000000',
                 effects: [],
                 effectIntensity: 'medium',
               };

               const updateSeasonal = (patch: Partial<SeasonalBackgroundConfig>) => {
                 setFormData(prev => ({
                   ...prev,
                   appearance: {
                     ...prev.appearance,
                     seasonal: {
                       ...currentSeasonal,
                       ...patch,
                     },
                   },
                 }));
               };

               const toggleEffect = (effectId: VisualEffectId) => {
                 const exists = currentSeasonal.effects.includes(effectId);
                 const nextEffects = exists
                   ? currentSeasonal.effects.filter(id => id !== effectId)
                   : [...currentSeasonal.effects, effectId];
                 updateSeasonal({
                   enabled: nextEffects.length > 0 || currentSeasonal.backgroundType !== 'theme' ? true : currentSeasonal.enabled,
                   effects: nextEffects,
                 });
               };

               const applySeasonPreset = (seasonId: SeasonThemeId) => {
                 const preset = SEASON_PRESETS.find(s => s.id === seasonId);
                 if (!preset) return;
                 if (seasonId === 'custom') {
                   updateSeasonal({
                     enabled: true,
                     season: 'custom',
                   });
                   return;
                 }
                 updateSeasonal({
                   ...currentSeasonal,
                   ...preset.defaults,
                   season: seasonId,
                 });
               };

               return (
                 <div className="space-y-8 animate-fade-in">
                   <SectionHeader
                     title="Fondos, Temporadas del Año y Efectos"
                     subtitle="Transforma la página web por temporadas (Navidad, Año Nuevo, Carnaval, Verano, etc.) o realiza cambios libres con fondos y múltiples efectos combinables."
                   />

                   {/* Master Switch + Live Mini Preview */}
                   <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                     <div className="lg:col-span-5 bg-gray-800/80 border border-gray-700 rounded-2xl p-6 flex flex-col justify-between space-y-5">
                       <div className="flex items-start justify-between gap-4">
                         <div>
                           <h3 className="text-white font-bold text-base flex items-center gap-2">
                             <Sparkles size={18} className="text-secondary" />
                             Estado del Modo Temporada / Fondo
                           </h3>
                           <p className="text-xs text-gray-400 mt-1">
                             Activa o desactiva los fondos personalizados y efectos animados en toda la página pública.
                           </p>
                         </div>
                         <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                           <input
                             type="checkbox"
                             checked={currentSeasonal.enabled}
                             onChange={(e) => updateSeasonal({ enabled: e.target.checked })}
                             className="sr-only peer"
                           />
                           <div className="w-12 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                         </label>
                       </div>

                       <div className="bg-gray-900/80 border border-gray-700/80 rounded-xl p-4 space-y-2 text-xs">
                         <div className="flex items-center justify-between text-gray-300">
                           <span>Temporada activa:</span>
                           <span className="font-bold text-secondary">
                             {SEASON_PRESETS.find(p => p.id === currentSeasonal.season)?.emoji}{' '}
                             {SEASON_PRESETS.find(p => p.id === currentSeasonal.season)?.name || 'Personalizado'}
                           </span>
                         </div>
                         <div className="flex items-center justify-between text-gray-300">
                           <span>Tipo de fondo:</span>
                           <span className="font-semibold text-white uppercase">
                             {currentSeasonal.backgroundType === 'theme'
                               ? 'Estándar del Tema'
                               : currentSeasonal.backgroundType === 'solid'
                                 ? 'Color Sólido'
                                 : currentSeasonal.backgroundType === 'gradient'
                                   ? 'Degradado Dual'
                                   : 'Imagen Personalizada'}
                           </span>
                         </div>
                         <div className="flex items-center justify-between text-gray-300">
                           <span>Efectos activos ({currentSeasonal.effects.length}):</span>
                           <span className="font-semibold text-emerald-400">
                             {currentSeasonal.effects.length > 0
                               ? currentSeasonal.effects
                                   .map(ef => VISUAL_EFFECT_OPTIONS.find(o => o.id === ef)?.emoji)
                                   .join(' ')
                               : 'Ninguno'}
                           </span>
                         </div>
                       </div>

                       {/* Intensity Control */}
                       <div>
                         <label className="block text-xs font-bold text-gray-300 uppercase tracking-wider mb-2">
                           Intensidad de los Efectos
                         </label>
                         <div className="grid grid-cols-3 gap-2">
                           {[
                             { id: 'low', label: 'Suave' },
                             { id: 'medium', label: 'Normal' },
                             { id: 'high', label: 'Intenso' },
                           ].map((lvl) => (
                             <button
                               key={lvl.id}
                               type="button"
                               onClick={() => updateSeasonal({ effectIntensity: lvl.id as any })}
                               className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                                 (currentSeasonal.effectIntensity || 'medium') === lvl.id
                                   ? 'bg-secondary text-primary border-secondary shadow'
                                   : 'bg-gray-900 text-gray-300 border-gray-700 hover:border-gray-500'
                               }`}
                             >
                               {lvl.label}
                             </button>
                           ))}
                         </div>
                       </div>
                     </div>

                     {/* Live Interactive Preview */}
                     <div className="lg:col-span-7 relative min-h-[240px] rounded-2xl overflow-hidden border border-gray-700 bg-gray-950 shadow-2xl flex flex-col items-center justify-center p-6">
                       <BackgroundEffects config={currentSeasonal} previewMode={true} />
                       <div className="relative z-20 text-center space-y-2 max-w-md bg-black/45 backdrop-blur-md px-6 py-4 rounded-2xl border border-white/15">
                         <span className="inline-block px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-secondary/20 text-secondary border border-secondary/30">
                           Vista Previa en Vivo
                         </span>
                         <h4 className="text-lg sm:text-xl font-black text-white">
                           {formData.general.stationName || 'BUENÍSIMA'}
                         </h4>
                         <p className="text-xs text-gray-200">
                           {currentSeasonal.enabled
                             ? 'Así lucirá tu fondo y la combinación de efectos visuales en la página principal.'
                             : 'Activa el interruptor de la izquierda para previsualizar el fondo y los efectos.'}
                         </p>
                       </div>
                     </div>
                   </div>

                   {/* Step 1: Temporadas del Año / Cambio Libre */}
                   <div className="bg-gray-800/70 border border-gray-700 rounded-2xl p-6 space-y-4">
                     <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                       <div>
                         <h3 className="text-white font-bold text-base flex items-center gap-2">
                           <Calendar size={18} className="text-secondary" />
                           1. Selecciona una Temporada del Año o Cambio Libre
                         </h3>
                         <p className="text-xs text-gray-400">
                           Haz clic en cualquier temporada para aplicar automáticamente su ambiente y efectos, o elige "Cambio Libre" para personalizarlo todo desde cero.
                         </p>
                       </div>
                     </div>

                     <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                       {SEASON_PRESETS.map((preset) => {
                         const isSelected = currentSeasonal.season === preset.id;
                         return (
                           <button
                             key={preset.id}
                             type="button"
                             onClick={() => applySeasonPreset(preset.id)}
                             className={`p-4 rounded-xl border text-left transition-all relative ${
                               isSelected
                                 ? 'bg-secondary/15 border-secondary ring-2 ring-secondary/40 shadow-lg'
                                 : 'bg-gray-900/70 border-gray-700 hover:border-gray-500'
                             }`}
                           >
                             <div className="flex items-center justify-between mb-1.5">
                               <span className="font-bold text-sm text-white flex items-center gap-2">
                                 <span className="text-lg">{preset.emoji}</span>
                                 {preset.name}
                               </span>
                               {isSelected && <CheckCircle2 size={16} className="text-secondary flex-shrink-0" />}
                             </div>
                             <p className="text-[11px] text-gray-400 leading-relaxed">{preset.description}</p>
                           </button>
                         );
                       })}
                     </div>
                   </div>

                   {/* Step 2: Background Type & Customization (Cambios Libres) */}
                   <div className="bg-gray-800/70 border border-gray-700 rounded-2xl p-6 space-y-5">
                     <div>
                       <h3 className="text-white font-bold text-base flex items-center gap-2">
                         <ImageIcon size={18} className="text-secondary" />
                         2. Cambio de Fondo de la Página (Libre o Sobre Temporada)
                       </h3>
                       <p className="text-xs text-gray-400">
                         Elige si quieres mantener los colores del tema o aplicar un color sólido, un degradado o una imagen de fondo personalizada en toda la web.
                       </p>
                     </div>

                     <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                       {[
                         { id: 'theme', label: 'Estándar del Tema', desc: 'Fondo claro/obscuro normal' },
                         { id: 'solid', label: 'Color Sólido', desc: 'Un color único en toda la web' },
                         { id: 'gradient', label: 'Degradado Dual', desc: 'Mezcla fluida de 2 colores' },
                         { id: 'image', label: 'Imagen de Fondo', desc: 'Foto por URL o subida desde PC' },
                       ].map((opt) => {
                         const active = currentSeasonal.backgroundType === opt.id;
                         return (
                           <button
                             key={opt.id}
                             type="button"
                             onClick={() =>
                               updateSeasonal({
                                 enabled: opt.id !== 'theme' ? true : currentSeasonal.enabled,
                                 backgroundType: opt.id as BackgroundStyleType,
                                 season: currentSeasonal.season === 'default' && opt.id !== 'theme' ? 'custom' : currentSeasonal.season,
                               })
                             }
                             className={`p-3.5 rounded-xl border text-left transition-all ${
                               active
                                 ? 'bg-primary/25 border-secondary text-white ring-1 ring-secondary/50'
                                 : 'bg-gray-900/60 border-gray-700 text-gray-300 hover:border-gray-500'
                             }`}
                           >
                             <div className="font-bold text-xs sm:text-sm text-white">{opt.label}</div>
                             <div className="text-[11px] text-gray-400 mt-0.5">{opt.desc}</div>
                           </button>
                         );
                       })}
                     </div>

                     {/* Solid Color Options */}
                     {currentSeasonal.backgroundType === 'solid' && (
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-700/60">
                         <InputGroup label="Color de Fondo Sólido">
                           <div className="flex gap-2">
                             <input
                               type="color"
                               value={currentSeasonal.backgroundColor || '#030712'}
                               onChange={(e) => updateSeasonal({ enabled: true, backgroundColor: e.target.value })}
                               className="h-11 w-20 rounded-lg cursor-pointer border border-gray-600 bg-transparent"
                             />
                             <input
                               type="text"
                               value={currentSeasonal.backgroundColor || '#030712'}
                               onChange={(e) => updateSeasonal({ enabled: true, backgroundColor: e.target.value })}
                               className="flex-1 bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg uppercase text-sm"
                             />
                           </div>
                         </InputGroup>
                       </div>
                     )}

                     {/* Gradient Options */}
                     {currentSeasonal.backgroundType === 'gradient' && (
                       <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-gray-700/60">
                         <InputGroup label="Color Inicial del Degradado">
                           <div className="flex gap-2">
                             <input
                               type="color"
                               value={currentSeasonal.gradientStart || '#071b16'}
                               onChange={(e) => updateSeasonal({ enabled: true, gradientStart: e.target.value })}
                               className="h-11 w-16 rounded-lg cursor-pointer border border-gray-600 bg-transparent"
                             />
                             <input
                               type="text"
                               value={currentSeasonal.gradientStart || '#071b16'}
                               onChange={(e) => updateSeasonal({ enabled: true, gradientStart: e.target.value })}
                               className="flex-1 bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg uppercase text-sm"
                             />
                           </div>
                         </InputGroup>
                         <InputGroup label="Color Final del Degradado">
                           <div className="flex gap-2">
                             <input
                               type="color"
                               value={currentSeasonal.gradientEnd || '#2a080e'}
                               onChange={(e) => updateSeasonal({ enabled: true, gradientEnd: e.target.value })}
                               className="h-11 w-16 rounded-lg cursor-pointer border border-gray-600 bg-transparent"
                             />
                             <input
                               type="text"
                               value={currentSeasonal.gradientEnd || '#2a080e'}
                               onChange={(e) => updateSeasonal({ enabled: true, gradientEnd: e.target.value })}
                               className="flex-1 bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg uppercase text-sm"
                             />
                           </div>
                         </InputGroup>
                         <InputGroup label="Dirección del Degradado">
                           <select
                             value={currentSeasonal.gradientDirection || '135deg'}
                             onChange={(e) => updateSeasonal({ enabled: true, gradientDirection: e.target.value })}
                             className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg text-sm"
                           >
                             <option value="135deg">Diagonal (↘ 135°)</option>
                             <option value="180deg">Vertical (↓ Arriba a Abajo)</option>
                             <option value="90deg">Horizontal (→ Izquierda a Derecha)</option>
                             <option value="45deg">Diagonal Inversa (↗ 45°)</option>
                           </select>
                         </InputGroup>
                       </div>
                     )}

                     {/* Image Background Options */}
                     {currentSeasonal.backgroundType === 'image' && (
                       <div className="space-y-4 pt-2 border-t border-gray-700/60">
                         <MediaUploader
                           label="Imagen de Fondo (URL o subir desde tu PC)"
                           value={currentSeasonal.backgroundImageUrl || ''}
                           onChange={(val) => updateSeasonal({ enabled: true, backgroundImageUrl: resolveDirectImageUrl(val) })}
                           type="image"
                         />
                         <div className="flex items-center gap-3">
                           <input
                             id="bgFixedToggle"
                             type="checkbox"
                             checked={currentSeasonal.backgroundFixed !== false}
                             onChange={(e) => updateSeasonal({ backgroundFixed: e.target.checked })}
                             className="w-4 h-4 accent-secondary rounded"
                           />
                           <label htmlFor="bgFixedToggle" className="text-sm text-gray-300 font-medium cursor-pointer">
                             Mantener imagen fija al hacer scroll (Efecto Parallax)
                           </label>
                         </div>
                       </div>
                     )}

                     {/* Contrast Overlay Slider (for solid, gradient, or image) */}
                     {currentSeasonal.backgroundType !== 'theme' && (
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-gray-700/60">
                         <InputGroup label={`Velo de Contraste (${Math.round((currentSeasonal.overlayOpacity ?? 0.4) * 100)}% para legibilidad)`}>
                           <input
                             type="range"
                             min="0"
                             max="0.85"
                             step="0.05"
                             value={currentSeasonal.overlayOpacity ?? 0.4}
                             onChange={(e) => updateSeasonal({ overlayOpacity: parseFloat(e.target.value) })}
                             className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-secondary"
                           />
                         </InputGroup>
                         <InputGroup label="Color del Velo">
                           <div className="flex gap-2">
                             <input
                               type="color"
                               value={currentSeasonal.overlayColor || '#000000'}
                               onChange={(e) => updateSeasonal({ overlayColor: e.target.value })}
                               className="h-10 w-16 rounded-lg cursor-pointer border border-gray-600 bg-transparent"
                             />
                             <input
                               type="text"
                               value={currentSeasonal.overlayColor || '#000000'}
                               onChange={(e) => updateSeasonal({ overlayColor: e.target.value })}
                               className="flex-1 bg-gray-900 border border-gray-600 text-white p-2 rounded-lg uppercase text-xs"
                             />
                           </div>
                         </InputGroup>
                       </div>
                     )}
                   </div>

                   {/* Step 3: Multi-Select Visual Effects */}
                   <div className="bg-gray-800/70 border border-gray-700 rounded-2xl p-6 space-y-4">
                     <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                       <div>
                         <h3 className="text-white font-bold text-base flex items-center gap-2">
                           <Sparkles size={18} className="text-secondary" />
                           3. Opciones Múltiples de Efectos Visuales (Combinables)
                         </h3>
                         <p className="text-xs text-gray-400">
                           Puedes activar uno o varios efectos al mismo tiempo (por ejemplo: Nieve + Luces Navideñas + Estrellas).
                         </p>
                       </div>
                       {currentSeasonal.effects.length > 0 && (
                         <button
                           type="button"
                           onClick={() => updateSeasonal({ effects: [] })}
                           className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 text-xs font-bold self-start sm:self-auto"
                         >
                           Quitar todos los efectos
                         </button>
                       )}
                     </div>

                     <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                       {VISUAL_EFFECT_OPTIONS.map((effect) => {
                         const isChecked = currentSeasonal.effects.includes(effect.id);
                         return (
                           <button
                             key={effect.id}
                             type="button"
                             onClick={() => toggleEffect(effect.id)}
                             className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                               isChecked
                                 ? 'bg-emerald-500/15 border-emerald-400 text-white shadow-md ring-1 ring-emerald-400/50'
                                 : 'bg-gray-900/60 border-gray-700 text-gray-300 hover:border-gray-500'
                             }`}
                           >
                             <div className="flex items-center justify-between mb-1.5">
                               <span className="text-xl">{effect.emoji}</span>
                               <span
                                 className={`w-5 h-5 rounded-md flex items-center justify-center text-xs font-black border ${
                                   isChecked
                                     ? 'bg-emerald-500 border-emerald-400 text-black'
                                     : 'bg-gray-800 border-gray-600 text-transparent'
                                 }`}
                               >
                                 ✓
                               </span>
                             </div>
                             <div>
                               <div className="font-bold text-xs text-white">{effect.name}</div>
                               <div className="text-[11px] text-gray-400 mt-0.5 leading-snug">{effect.description}</div>
                             </div>
                           </button>
                         );
                       })}
                     </div>
                   </div>

                   <SaveAction />
                 </div>
               );
             })()}

             {activeTab === 'player' && (
              <div className="space-y-6 animate-fade-in">
                 <SectionHeader title="Ajustes del Reproductor" subtitle="Configura el diseño del reproductor, analizador de audio, títulos de canciones, carátulas en tiempo real y transmisión." />
                 
                 {/* Selector de Estilo del Reproductor */}
                 <div className="bg-gray-800 border border-gray-700 p-6 rounded-xl space-y-4">
                   <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                     <h3 className="text-white font-bold flex items-center gap-2">
                       <Radio size={18} className="text-secondary" /> Cambio de Estilo del Reproductor
                     </h3>
                     <span className="text-xs text-gray-400">
                       Selecciona el diseño visual activo para tus oyentes
                     </span>
                   </div>

                   <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                     {[
                       { id: 'modern', name: 'Studio Moderno', desc: 'Barra ancha con ecualizador animado en el fondo y portada destacada.' },
                       { id: 'card', name: 'Tarjeta Glass', desc: 'Tarjeta flotante con cristal esmerilado translúcido y resplandor.' },
                       { id: 'retro', name: 'Vinilo Neón', desc: 'Disco de vinilo giratorio con estilo retro clásico al reproducir.' },
                       { id: 'compact', name: 'Minimalista', desc: 'Línea compacta ultra ligera que ahorra espacio en pantalla.' },
                       { id: 'sticky', name: 'Barra Fija (Dock)', desc: 'Fijada en la parte inferior mientras los oyentes bajan en la web.' }
                     ].map((styleOpt) => {
                       const isSelected = (formData.appearance.radioPlayer?.playerStyle || 'modern') === styleOpt.id;
                       return (
                         <button
                           key={styleOpt.id}
                           type="button"
                           onClick={() => {
                             setFormData(prev => ({
                               ...prev,
                               appearance: {
                                 ...prev.appearance,
                                 radioPlayer: {
                                   ...prev.appearance.radioPlayer,
                                   playerStyle: styleOpt.id as any
                                 }
                               }
                             }));
                           }}
                           className={`p-4 rounded-xl border text-left transition-all ${
                             isSelected
                               ? 'bg-secondary/10 border-secondary text-white shadow-lg shadow-secondary/10 ring-2 ring-secondary/40'
                               : 'bg-gray-900/60 border-gray-700 text-gray-400 hover:border-gray-500 hover:text-white'
                           }`}
                         >
                           <div className="flex items-center justify-between mb-1.5">
                             <span className="font-bold text-sm text-white">{styleOpt.name}</span>
                             {isSelected && <span className="w-2.5 h-2.5 rounded-full bg-secondary animate-pulse"></span>}
                           </div>
                           <p className="text-[11px] text-gray-400 leading-snug">{styleOpt.desc}</p>
                         </button>
                       );
                     })}
                   </div>
                 </div>

                 {/* Configuración de Streaming y Portada */}
                 <div className="bg-gray-800 border border-gray-700 p-6 rounded-xl space-y-4">
                   <h3 className="text-white font-bold flex items-center gap-2">
                     <Radio size={18} className="text-secondary" /> Streaming de Audio y Carátula de Respaldo
                   </h3>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                       <label className="block text-xs font-bold text-gray-300 uppercase mb-2">URL del Streaming Principal (Icecast / Shoutcast)</label>
                       <input
                         type="text"
                         value={formData.general.streamUrl}
                         onChange={(e) => setFormData(prev => ({ ...prev, general: { ...prev.general, streamUrl: e.target.value } }))}
                         placeholder="https://redradioypc.com:8010/live"
                         className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-secondary outline-none text-sm font-mono"
                       />
                     </div>
                     <div>
                       <label className="block text-xs font-bold text-gray-300 uppercase mb-2">Carátula de Radio por Defecto (Cuando no haya tema)</label>
                       <div className="flex gap-2">
                         <input
                           type="text"
                           value={formData.appearance.radioPlayer?.customCoverUrl || formData.general.defaultCoverUrl || ''}
                           onChange={(e) => {
                             const val = resolveDirectImageUrl(e.target.value);
                             setFormData(prev => ({
                               ...prev,
                               appearance: {
                                 ...prev.appearance,
                                 radioPlayer: { ...prev.appearance.radioPlayer, customCoverUrl: val }
                               },
                               general: { ...prev.general, defaultCoverUrl: val }
                             }));
                           }}
                           placeholder="https://i.ibb.co/kVQLN1F1/Logo-Buenisima-esfera-512x256.png"
                           className="flex-1 bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-secondary outline-none text-sm"
                         />
                         <button
                           type="button"
                           onClick={() => {
                             setFormData(prev => ({
                               ...prev,
                               appearance: {
                                 ...prev.appearance,
                                 radioPlayer: { ...prev.appearance.radioPlayer, customCoverUrl: '/images/default-cover.svg' }
                               },
                               general: { ...prev.general, defaultCoverUrl: '/images/default-cover.svg' }
                             }));
                           }}
                           className="px-3 bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap"
                         >
                           Logo Buenísima
                         </button>
                       </div>
                     </div>
                   </div>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-gray-800 border border-gray-700 p-6 rounded-xl space-y-4">
                        <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                            <Monitor size={18} className="text-primary" /> Metadatos y Visualización en Vivo
                        </h3>
                        
                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.appearance.radioPlayer?.enableAutoMetadata !== false}
                                onChange={(e) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        appearance: { 
                                            ...prev.appearance, 
                                            radioPlayer: { 
                                                ...(prev.appearance.radioPlayer || {}), 
                                                enableAutoMetadata: e.target.checked 
                                            } 
                                        }
                                    }));
                                }}
                                className="form-checkbox h-5 w-5 text-primary rounded border-gray-600 bg-gray-700" 
                            />
                            <div className="flex flex-col">
                                <span className="text-white font-medium">Metadatos Automáticos (Títulos/Portadas)</span>
                                <span className="text-[11px] text-gray-400">Desactiva esto si prefieres mostrar solo el eslogan estático de la radio.</span>
                            </div>
                        </label>

                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.appearance.radioPlayer?.showAnalyzer !== false}
                                onChange={(e) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        appearance: { 
                                            ...prev.appearance, 
                                            radioPlayer: { ...prev.appearance.radioPlayer, showAnalyzer: e.target.checked } 
                                        }
                                    }));
                                }}
                                className="form-checkbox h-5 w-5 text-primary rounded border-gray-600 bg-gray-700" 
                            />
                            <div className="flex flex-col">
                                <span className="text-white font-medium">Mostrar Analizador Musical</span>
                                <span className="text-[11px] text-gray-400">Línea de visualizador continuo en la parte inferior del reproductor.</span>
                            </div>
                        </label>

                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.appearance.radioPlayer?.showSongInsights !== false && formData.appearance.radioPlayer?.songInsightsConfig?.enabled !== false}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setFormData(prev => ({
                                        ...prev,
                                        appearance: { 
                                            ...prev.appearance, 
                                            radioPlayer: { 
                                                ...prev.appearance.radioPlayer, 
                                                showSongInsights: checked,
                                                songInsightsConfig: {
                                                    ...(prev.appearance.radioPlayer?.songInsightsConfig || { enabled: checked }),
                                                    enabled: checked
                                                }
                                            } 
                                        }
                                    }));
                                }}
                                className="form-checkbox h-5 w-5 text-secondary rounded border-gray-600 bg-gray-700" 
                            />
                            <div className="flex flex-col">
                                <span className="text-white font-medium">Panel de Historia de la Canción y Artista</span>
                                <span className="text-[11px] text-gray-400">Muestra datos reales del artista, historia, anécdotas, mensajes positivos y comercios aliados dentro del reproductor.</span>
                            </div>
                        </label>

                        <button
                            type="button"
                            onClick={() => setActiveTab('songinsights')}
                            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-all"
                        >
                            <span className="flex items-center gap-2">
                                <BookOpen size={15} />
                                Configurar Info Canción, Mensajes y Comercios Aliados
                            </span>
                            <span>&rarr;</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab('visualizer')}
                            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-secondary/10 hover:bg-secondary/20 border border-secondary/30 text-secondary text-xs font-bold transition-all"
                        >
                            <span className="flex items-center gap-2">
                                <Activity size={15} />
                                Configurar Estilos, Colores y Perfiles del Visualizador
                            </span>
                            <span>&rarr;</span>
                        </button>

                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.appearance.radioPlayer?.showMetadata !== false}
                                onChange={(e) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        appearance: { 
                                            ...prev.appearance, 
                                            radioPlayer: { ...prev.appearance.radioPlayer, showMetadata: e.target.checked } 
                                        }
                                    }));
                                }}
                                className="form-checkbox h-5 w-5 text-primary rounded border-gray-600 bg-gray-700" 
                            />
                            <div className="flex flex-col">
                                <span className="text-white font-medium">Habilitar Títulos Dinámicos</span>
                                <span className="text-[11px] text-gray-400 leading-tight">Muestra el nombre del artista y la canción que está sonando en tiempo real.</span>
                            </div>
                        </label>

                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.appearance.radioPlayer?.showCover !== false}
                                onChange={(e) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        appearance: { 
                                            ...prev.appearance, 
                                            radioPlayer: { ...prev.appearance.radioPlayer, showCover: e.target.checked } 
                                        }
                                    }));
                                }}
                                className="form-checkbox h-5 w-5 text-primary rounded border-gray-600 bg-gray-700" 
                            />
                            <div className="flex flex-col">
                                <span className="text-white font-medium">Habilitar Portadas Automáticas</span>
                                <span className="text-[11px] text-gray-400 leading-tight">Busca y muestra la carátula oficial del disco o single que está al aire.</span>
                            </div>
                        </label>

                        {/* Live Metadata Diagnostic Box */}
                        <div className="mt-4 p-4 bg-gray-900/80 rounded-xl border border-gray-700 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                                    <Radio size={14} className="text-secondary" /> Prueba de Metadatos del Streaming
                                </span>
                                <button
                                    type="button"
                                    onClick={handleTestMetadata}
                                    disabled={isTestingMetadata}
                                    className="px-3 py-1.5 bg-secondary text-primary font-bold text-xs rounded-lg hover:bg-yellow-400 transition-all active:scale-95 disabled:opacity-50"
                                >
                                    {isTestingMetadata ? 'Consultando...' : 'Comprobar en Vivo'}
                                </button>
                            </div>

                            {playerTestMetadata && (
                                <div className="p-3 bg-black/60 rounded-lg border border-secondary/30 flex items-center gap-3 animate-fade-in">
                                    {playerTestMetadata.cover ? (
                                        <img 
                                            src={playerTestMetadata.cover} 
                                            alt="Cover" 
                                            className="w-14 h-14 rounded-lg object-cover border border-white/20 shadow-md flex-shrink-0"
                                            referrerPolicy="no-referrer"
                                        />
                                    ) : (
                                        <div className="w-14 h-14 rounded-lg bg-gray-800 flex items-center justify-center text-gray-500 flex-shrink-0">
                                            <Disc size={24} />
                                        </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-bold text-secondary truncate uppercase">{playerTestMetadata.artist || 'Artista Detectado'}</p>
                                        <p className="text-sm font-black text-white truncate">{playerTestMetadata.title || 'Título Detectado'}</p>
                                        <span className="inline-block mt-1 text-[10px] text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                            ✓ Metadatos y carátula sincronizados
                                        </span>
                                    </div>
                                </div>
                            )}

                            <p className="text-[11px] text-gray-400 italic">
                                * Los títulos y portadas se consultan del streaming de audio y de Apple Music en alta resolución.
                            </p>
                        </div>
                    </div>

                    <div className="bg-gray-800 border border-gray-700 p-6 rounded-xl space-y-4">
                        <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                            <Video size={18} className="text-secondary" /> Transmisión de Video
                        </h3>
                        
                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.appearance.radioPlayer?.videoMode || false}
                                onChange={(e) => {
                                    setFormData(prev => ({
                                        ...prev,
                                        appearance: { 
                                            ...prev.appearance, 
                                            radioPlayer: { ...prev.appearance.radioPlayer, videoMode: e.target.checked } 
                                        }
                                    }));
                                }}
                                className="form-checkbox h-5 w-5 text-secondary rounded border-gray-600 bg-gray-700" 
                            />
                            <span className="text-white font-medium">Activar Reproductor de Video en el Header</span>
                        </label>

                        {formData.appearance.radioPlayer?.videoMode && (
                            <div className="space-y-4 pt-2 animate-fade-in">
                                <InputGroup label="URL de YouTube Live / Video" className="mb-0">
                                    <input 
                                        type="text" 
                                        value={formData.appearance.radioPlayer?.videoUrl || ''} 
                                        onChange={e => setFormData(prev => ({
                                            ...prev,
                                            appearance: {
                                                ...prev.appearance,
                                                radioPlayer: { ...prev.appearance.radioPlayer, videoUrl: e.target.value }
                                            }
                                        }))}
                                        className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg text-sm focus:border-secondary outline-none transition-all"
                                        placeholder="Ej: https://www.youtube.com/watch?v=..."
                                    />
                                </InputGroup>

                                <div>
                                    <InputGroup label="Modo de Visualización" className="mb-2">
                                        <select 
                                            value={formData.appearance.radioPlayer?.videoLayout || 'compact'}
                                            onChange={e => setFormData(prev => ({
                                                ...prev,
                                                appearance: {
                                                    ...prev.appearance,
                                                    radioPlayer: { ...prev.appearance.radioPlayer, videoLayout: e.target.value as any }
                                                }
                                            }))}
                                            className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg text-sm focus:border-secondary outline-none"
                                        >
                                            <option value="compact">Compacto (En la barra del reproductor)</option>
                                            <option value="full">Expandido (Banner Widescreen completo)</option>
                                        </select>
                                    </InputGroup>

                                    {/* Size presets for compact mode */}
                                    {formData.appearance.radioPlayer?.videoLayout !== 'full' && (
                                        <div className="space-y-2 mt-3">
                                            <label className="text-xs font-semibold text-gray-300">Tamaño Rápido Preconfigurado (16:9):</label>
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                {[
                                                    { label: 'Pequeño', w: 240, h: 135 },
                                                    { label: 'Mediano', w: 320, h: 180 },
                                                    { label: 'Grande', w: 400, h: 225 },
                                                    { label: 'HD', w: 480, h: 270 }
                                                ].map(preset => {
                                                    const isSelected = (formData.appearance.radioPlayer?.videoWidth === preset.w) && 
                                                                       (formData.appearance.radioPlayer?.videoHeight === preset.h);
                                                    return (
                                                        <button
                                                            key={preset.label}
                                                            type="button"
                                                            onClick={() => {
                                                                setFormData(prev => ({
                                                                    ...prev,
                                                                    appearance: {
                                                                        ...prev.appearance,
                                                                        radioPlayer: {
                                                                            ...prev.appearance.radioPlayer,
                                                                            videoWidth: preset.w,
                                                                            videoHeight: preset.h
                                                                        }
                                                                    }
                                                                }));
                                                            }}
                                                            className={`px-2.5 py-1.5 text-xs rounded-lg font-medium border transition-all text-center ${isSelected ? 'bg-secondary text-primary font-bold border-secondary shadow-md' : 'bg-gray-900 border-gray-700 text-gray-300 hover:border-gray-500'}`}
                                                        >
                                                            {preset.label}
                                                            <span className="block text-[10px] opacity-75 font-mono">{preset.w}×{preset.h}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    <div className="mt-3">
                                        <InputGroup label="Dimensiones Personalizadas (Ancho × Alto en px)" className="mb-0">
                                            <div className="flex gap-2">
                                                <input 
                                                    type="number"
                                                    value={formData.appearance.radioPlayer?.videoWidth || 320}
                                                    onChange={e => setFormData(prev => ({
                                                        ...prev,
                                                        appearance: {
                                                            ...prev.appearance,
                                                            radioPlayer: { ...prev.appearance.radioPlayer, videoWidth: parseInt(e.target.value) || 320 }
                                                        }
                                                    }))}
                                                    className="w-full bg-gray-900 border border-gray-600 text-white p-2 rounded-lg text-xs"
                                                    placeholder="Ancho (px)"
                                                />
                                                <input 
                                                    type="number"
                                                    value={formData.appearance.radioPlayer?.videoHeight || 180}
                                                    onChange={e => setFormData(prev => ({
                                                        ...prev,
                                                        appearance: {
                                                            ...prev.appearance,
                                                            radioPlayer: { ...prev.appearance.radioPlayer, videoHeight: parseInt(e.target.value) || 180 }
                                                        }
                                                    }))}
                                                    className="w-full bg-gray-900 border border-gray-600 text-white p-2 rounded-lg text-xs"
                                                    placeholder="Alto (px)"
                                                />
                                            </div>
                                        </InputGroup>
                                    </div>
                                </div>

                                <div className="p-3 bg-secondary/10 rounded-lg border border-secondary/20">
                                    <p className="text-[11px] text-secondary/80 flex items-center gap-2">
                                        <Sparkles size={12} /> Ideal para transmisiones simultáneas de video en vivo (YouTube Live).
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="bg-gray-800 border border-gray-700 p-6 rounded-xl space-y-4">
                        <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                            <Disc size={18} className="text-secondary" /> Gestor de Pistas y Respaldo (AutoDJ)
                        </h3>
                        <p className="text-xs text-gray-400">Configura pistas de audio locales para reproducción automática o como respaldo.</p>
                        
                        <AutoDJManager 
                            tracks={formData.appearance.radioPlayer?.autoDJTracks || []}
                            mode={formData.appearance.radioPlayer?.autoDJMode || 'alphabetical'}
                            onChange={(tracks, mode) => setFormData(p => ({
                                ...p, 
                                appearance: {
                                    ...p.appearance,
                                    radioPlayer: {
                                        ...(p.appearance.radioPlayer || {}),
                                        autoDJTracks: tracks,
                                        autoDJMode: mode
                                    }
                                }
                            }))}
                        />
                    </div>
                 </div>
                 <SaveAction />
              </div>
            )}

            {activeTab === 'visualizer' && (
              <VisualizerManagerPanel
                formData={formData}
                setFormData={setFormData}
                onSave={handleSave}
                saveStatus={saveStatus}
              />
            )}

            {activeTab === 'songinsights' && (
              <SongInsightsManagerPanel
                formData={formData}
                setFormData={setFormData}
                onSave={handleSave}
                saveStatus={saveStatus}
              />
            )}

            {activeTab === 'ribbon' && (
                <div className="animate-fade-in space-y-6">
                    <SectionHeader 
                        title="Cintillos de Texto" 
                        subtitle="Configura los mensajes que aparecen debajo del banner principal. Puedes agregar múltiples cintillos que se mostrarán en una sola línea continua." 
                        action={
                            <button onClick={addRibbon} className="bg-primary text-white px-4 py-2 rounded-lg font-bold hover:bg-purple-900 flex items-center text-sm shadow-md transition-all active:scale-95">
                                <Plus size={18} className="mr-1"/> Agregar Cintillo
                            </button>
                        }
                    />

                    {/* Global Preview */}
                    {(formData.content.ribbons || []).some(r => r.visible) && (
                        <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 mb-8">
                            <h3 className="text-sm font-bold text-gray-400 uppercase mb-4 tracking-wider">Vista Previa Global (En Vivo)</h3>
                            <div className="border border-gray-900 rounded-lg overflow-hidden bg-black/20 min-h-[60px] flex items-center">
                                <div className="w-full overflow-hidden relative">
                                    <div className="flex whitespace-nowrap">
                                        {(formData.content.ribbons || []).filter(r => r.visible).map((r, i) => (
                                            <div 
                                                key={r.id} 
                                                className="py-3 px-8 flex-shrink-0"
                                                style={{ 
                                                    backgroundColor: r.backgroundColor, 
                                                    color: r.textColor, 
                                                    fontFamily: r.fontFamily, 
                                                    fontSize: `${r.fontSize}px` 
                                                }}
                                            >
                                                {r.text}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <p className="text-[10px] text-gray-500 mt-2 italic">* En la web pública, si tienen velocidad, se desplazarán continuamente.</p>
                        </div>
                    )}
                    
                    <div className="space-y-8">
                        {(formData.content.ribbons || []).map((ribbon, idx) => (
                            <div key={ribbon.id} className="bg-gray-800 rounded-xl border border-gray-700 relative group overflow-hidden">
                                <div className="bg-gray-700 px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-gray-600/50 transition-colors" onClick={(e) => toggleCollapse(ribbon.id, e)}>
                                    <div className="flex items-center gap-3">
                                        <div className="flex flex-col">
                                            <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, ribbons: moveArrayItem(prev.content.ribbons || [], idx, 'up')}})); }} disabled={idx === 0} className={`p-0.5 ${idx === 0 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronUp size={16}/></button>
                                            <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, ribbons: moveArrayItem(prev.content.ribbons || [], idx, 'down')}})); }} disabled={idx === (formData.content.ribbons || []).length - 1} className={`p-0.5 ${idx === (formData.content.ribbons || []).length - 1 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronDown size={16}/></button>
                                        </div>
                                        <span className="bg-primary text-white text-xs font-bold px-2 py-1 rounded">#{idx + 1}</span>
                                        <h3 className="font-bold text-white flex items-center text-sm truncate max-w-[200px] md:max-w-[400px]">
                                            {ribbon.text || "Cintillo sin texto"}
                                        </h3>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <span className="text-gray-400">
                                            {collapsedItems[ribbon.id] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                                        </span>
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); removeRibbon(ribbon.id); }} 
                                            className="text-red-400 hover:text-red-300 transition-colors p-1.5 bg-red-900/20 rounded-lg border border-red-900/50 flex items-center justify-center"
                                            title="Eliminar Cintillo"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>

                                {!collapsedItems[ribbon.id] && (
                                <div className="p-6 border-t border-gray-700/50">
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                        <div className="space-y-6">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider">Configuración</h3>
                                            <label className="relative inline-flex items-center cursor-pointer">
                                                <input 
                                                    type="checkbox" 
                                                    checked={ribbon.visible} 
                                                    onChange={(e) => updateRibbon(ribbon.id, 'visible', e.target.checked)}
                                                    className="sr-only peer"
                                                />
                                                <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                                <span className="ml-3 text-xs font-medium text-gray-400">{ribbon.visible ? 'Visible' : 'Oculto'}</span>
                                            </label>
                                        </div>

                                        <InputGroup label="Texto del Mensaje">
                                            <textarea 
                                                value={ribbon.text || ''}
                                                onChange={(e) => updateRibbon(ribbon.id, 'text', e.target.value)}
                                                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-3 text-white focus:border-primary outline-none h-24 resize-none"
                                                placeholder="Escribe el mensaje aquí..."
                                            />
                                        </InputGroup>

                                        <div className="grid grid-cols-2 gap-4">
                                            <InputGroup label="Fuente">
                                                <select 
                                                    value={ribbon.fontFamily || 'Inter'}
                                                    onChange={(e) => updateRibbon(ribbon.id, 'fontFamily', e.target.value)}
                                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white focus:border-primary outline-none text-sm"
                                                >
                                                    {FONT_OPTIONS.map(opt => (
                                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                    ))}
                                                </select>
                                            </InputGroup>

                                            <InputGroup label="Tamaño (px)">
                                                <input 
                                                    type="number" 
                                                    value={ribbon.fontSize || 16}
                                                    onChange={(e) => updateRibbon(ribbon.id, 'fontSize', parseInt(e.target.value))}
                                                    className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-white focus:border-primary outline-none"
                                                />
                                            </InputGroup>
                                        </div>

                                        <div className="grid grid-cols-2 gap-6">
                                            <InputGroup label="Color de Texto">
                                                <div className="flex items-center p-2 bg-gray-900 rounded-lg border border-gray-700">
                                                    <input 
                                                        type="color" 
                                                        value={ribbon.textColor || '#ffffff'}
                                                        onChange={(e) => updateRibbon(ribbon.id, 'textColor', e.target.value)}
                                                        className="w-12 h-10 rounded cursor-pointer border-none bg-transparent"
                                                    />
                                                    <input 
                                                        type="text" 
                                                        value={ribbon.textColor || '#ffffff'}
                                                        onChange={(e) => updateRibbon(ribbon.id, 'textColor', e.target.value)}
                                                        className="ml-2 flex-1 bg-transparent border-none text-xs text-white uppercase focus:ring-0"
                                                    />
                                                </div>
                                            </InputGroup>

                                            <InputGroup label="Color de Fondo">
                                                <div className="flex items-center p-2 bg-gray-900 rounded-lg border border-gray-700">
                                                    <input 
                                                        type="color" 
                                                        value={ribbon.backgroundColor || '#000000'}
                                                        onChange={(e) => updateRibbon(ribbon.id, 'backgroundColor', e.target.value)}
                                                        className="w-12 h-10 rounded cursor-pointer border-none bg-transparent"
                                                    />
                                                    <input 
                                                        type="text" 
                                                        value={ribbon.backgroundColor || '#000000'}
                                                        onChange={(e) => updateRibbon(ribbon.id, 'backgroundColor', e.target.value)}
                                                        className="ml-2 flex-1 bg-transparent border-none text-xs text-white uppercase focus:ring-0"
                                                    />
                                                </div>
                                            </InputGroup>
                                        </div>

                                        <InputGroup label={`Velocidad: ${ribbon.speed === 0 ? 'Estático' : ribbon.speed}`}>
                                            <input 
                                                type="range" 
                                                min="0" 
                                                max="100" 
                                                value={ribbon.speed || 0}
                                                onChange={(e) => updateRibbon(ribbon.id, 'speed', parseInt(e.target.value))}
                                                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary"
                                            />
                                        </InputGroup>
                                    </div>

                                    <div className="flex flex-col justify-center">
                                        <h3 className="text-xs font-bold text-gray-500 uppercase mb-3 tracking-widest">Vista Previa</h3>
                                        <div className="border border-gray-700 rounded-xl overflow-hidden bg-gray-900 min-h-[120px] flex items-center justify-center p-6 shadow-inner">
                                            {ribbon.visible ? (
                                                <div 
                                                    style={{ 
                                                        backgroundColor: ribbon.backgroundColor,
                                                        color: ribbon.textColor,
                                                        fontFamily: ribbon.fontFamily,
                                                        fontSize: `${ribbon.fontSize}px`
                                                    }}
                                                    className="w-full py-4 px-8 text-center shadow-lg rounded-lg overflow-hidden relative"
                                                >
                                                    {ribbon.speed > 0 ? (
                                                        <div style={{'--marquee-duration': `${Math.max(40, (100 - ribbon.speed) * 3.6 + 40)}s`} as React.CSSProperties} className="flex overflow-hidden">
                                                            <div className="whitespace-nowrap flex w-max animate-marquee">
                                                                <div className="flex pr-10">
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                </div>
                                                                <div className="flex pr-10">
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                    <span className="mr-10">{ribbon.text}</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        ribbon.text
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="flex flex-col items-center text-gray-600">
                                                    <EyeOff size={32} className="mb-2 opacity-20" />
                                                    <span className="italic text-sm">Cintillo Oculto</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                            )}
                        </div>
                    ))}

                        {(!formData.content.ribbons || formData.content.ribbons.length === 0) && (
                            <div className="text-center py-20 bg-gray-800/50 rounded-2xl border-2 border-dashed border-gray-700">
                                <Type size={48} className="mx-auto text-gray-600 mb-4 opacity-20" />
                                <p className="text-gray-400 font-medium">No hay cintillos configurados.</p>
                                <button onClick={addRibbon} className="mt-4 text-primary hover:text-white font-bold transition-colors">
                                    Haz clic aquí para agregar el primero
                                </button>
                            </div>
                        )}
                    </div>

                    <SaveAction />
                </div>
            )}
            
            {activeTab === 'header' && (
                <div className="space-y-6 animate-fade-in">
                    <SectionHeader title="Encabezado y Navegación" subtitle="Personaliza el logo, el título y los estilos del menú." />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                         <div className="space-y-4">
                             <InputGroup label="Nombre de la Estación (General)">
                                <input 
                                    type="text" 
                                    value={formData.general.stationName || ''} 
                                    onChange={e => {
                                        const val = e.target.value;
                                        setFormData(prev => ({
                                            ...prev, 
                                            general: {...prev.general, stationName: val},
                                            navigation: {
                                                ...prev.navigation,
                                                headerTitle: prev.navigation.headerTitle === undefined || prev.navigation.headerTitle === prev.general.stationName ? val : prev.navigation.headerTitle
                                            }
                                        }));
                                    }} 
                                    className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" 
                                    placeholder="Ej: Buenísima 98.7 FM"
                                />
                             </InputGroup>

                             <div className="flex items-center space-x-3 bg-gray-800 p-3 rounded-lg border border-gray-700">
                                <input 
                                    type="checkbox" 
                                    id="showTitle" 
                                    checked={formData.navigation.showTitle !== false} 
                                    onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, showTitle: e.target.checked}}))} 
                                    className="h-5 w-5 accent-primary rounded bg-gray-700 border-gray-600" 
                                />
                                <label htmlFor="showTitle" className="text-sm font-bold text-gray-300">Mostrar Título de Texto en el Menú</label>
                             </div>

                             {formData.navigation.showTitle !== false && (
                                <InputGroup label="Título en el Menú (Al lado del Logo)">
                                   <input 
                                       type="text" 
                                       value={formData.navigation.headerTitle !== undefined ? formData.navigation.headerTitle : (formData.general.stationName || '')} 
                                       onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, headerTitle: e.target.value}}))} 
                                       className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" 
                                       placeholder="Ej: Radio Unción"
                                   />
                                </InputGroup>
                             )}

                             <div className="flex items-center space-x-3 bg-gray-800 p-3 rounded-lg border border-gray-700">
                                <input type="checkbox" id="showLogo" checked={!!formData.navigation.showLogo} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, showLogo: e.target.checked}}))} className="h-5 w-5 accent-primary rounded bg-gray-700 border-gray-600" />
                                <label htmlFor="showLogo" className="text-sm font-bold text-gray-300">Mostrar Imagen de Logotipo</label>
                             </div>
                             {formData.navigation.showLogo && (
                                <>
                                    <MediaUploader 
                                        label="Logotipo" 
                                        value={formData.navigation.logoUrl || ''} 
                                        onChange={(val) => setFormData(prev => ({...prev, navigation: {...prev.navigation, logoUrl: val}}))} 
                                        type="image" 
                                    />
                                    <InputGroup label={`Tamaño del Logo: ${formData.navigation.logoHeight || 60}px`}>
                                        <input type="range" min="20" max="120" value={formData.navigation.logoHeight || 60} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, logoHeight: parseInt(e.target.value)}}))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer" />
                                    </InputGroup>
                                </>
                             )}
                         </div>
                         <div className="space-y-4">
                             <InputGroup label="Color de Fondo (Nav)">
                                <div className="flex space-x-2">
                                    <input type="color" value={formData.navigation.navBackgroundColor || '#000000'} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, navBackgroundColor: e.target.value}}))} className="h-10 w-16 rounded cursor-pointer border-none bg-transparent" />
                                    <input type="text" value={formData.navigation.navBackgroundColor || '#000000'} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, navBackgroundColor: e.target.value}}))} className="flex-1 bg-gray-800 border border-gray-600 text-white p-2 rounded-lg" />
                                </div>
                             </InputGroup>
                             <InputGroup label="Color de Texto (Links)">
                                <div className="flex space-x-2">
                                    <input type="color" value={formData.navigation.navTextColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, navTextColor: e.target.value}}))} className="h-10 w-16 rounded cursor-pointer border-none bg-transparent" />
                                    <input type="text" value={formData.navigation.navTextColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, navTextColor: e.target.value}}))} className="flex-1 bg-gray-800 border border-gray-600 text-white p-2 rounded-lg" />
                                </div>
                             </InputGroup>
                             <InputGroup label="Color Resaltado (Active)">
                                <div className="flex space-x-2">
                                    <input type="color" value={formData.navigation.navActiveColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, navActiveColor: e.target.value}}))} className="h-10 w-16 rounded cursor-pointer border-none bg-transparent" />
                                    <input type="text" value={formData.navigation.navActiveColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, navActiveColor: e.target.value}}))} className="flex-1 bg-gray-800 border border-gray-600 text-white p-2 rounded-lg" />
                                </div>
                             </InputGroup>
                             <InputGroup label={`Tamaño de Fuente Menú: ${formData.navigation.navFontSize || 14}px`}>
                                <input type="range" min="10" max="24" value={formData.navigation.navFontSize || 14} onChange={e => setFormData(prev => ({...prev, navigation: {...prev.navigation, navFontSize: parseInt(e.target.value)}}))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary" />
                             </InputGroup>
                         </div>
                    </div>

                    <SaveAction />
                </div>
            )}

            {activeTab === 'sections' && (
              <div className="space-y-6 animate-fade-in">
                 <SectionHeader 
                    title="Configuración del Menú" 
                    subtitle="Gestiona el orden, los nombres y la jerarquía de los enlaces en el menú principal." 
                    action={
                        <button onClick={() => addNavItem()} className="bg-primary text-white px-4 py-2 rounded-lg font-bold hover:bg-purple-900 flex items-center text-sm shadow-md transition-all active:scale-95">
                            <Plus size={18} className="mr-1"/> Agregar al Menú
                        </button>
                    }
                 />
                 
                 <div className="bg-gray-800 p-6 rounded-xl border border-gray-700">
                    <div className="space-y-4">
                        {(formData.navigation.items || []).map(item => (
                            <div key={item.id}>
                                {(() => {
                                    const renderItem = (navItem: NavItemConfig, level = 0): React.ReactNode => (
                                        <div key={navItem.id} className={`bg-gray-900 border rounded-xl overflow-hidden mb-3 ${level > 0 ? 'ml-6 md:ml-12 border-gray-700' : 'border-gray-800 shadow-lg shadow-black/20'}`}>
                                            <div className="bg-gray-800 px-4 py-2.5 flex items-center justify-between gap-4 border-b border-gray-700">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex flex-col">
                                                        <button onClick={() => moveNavItem(navItem.id, 'up')} className="text-gray-500 hover:text-white p-0.5" title="Subir"><ChevronUp size={14}/></button>
                                                        <button onClick={() => moveNavItem(navItem.id, 'down')} className="text-gray-500 hover:text-white p-0.5" title="Bajar"><ChevronDown size={14}/></button>
                                                    </div>
                                                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${navItem.visible ? 'bg-primary/20 text-primary' : 'bg-gray-700 text-gray-500'}`}>
                                                        {navItem.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                                                    </div>
                                                    <input 
                                                        type="text" 
                                                        value={navItem.label} 
                                                        onChange={e => updateNavItem(navItem.id, 'label', e.target.value)}
                                                        className="bg-transparent border-none text-white font-bold focus:ring-0 p-0 text-sm md:text-base outline-none min-w-[150px]"
                                                        placeholder="Nombre del Item"
                                                    />
                                                </div>
                                                
                                                <div className="flex items-center gap-2">
                                                    <label className="relative inline-flex items-center cursor-pointer">
                                                        <input 
                                                            type="checkbox" 
                                                            checked={!!navItem.visible} 
                                                            onChange={(e) => updateNavItem(navItem.id, 'visible', e.target.checked)}
                                                            className="sr-only peer"
                                                        />
                                                        <div className="w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                                    </label>
                                                    <button 
                                                        onClick={() => removeNavItem(navItem.id)}
                                                        className="text-gray-400 hover:text-red-500 p-1.5 transition-colors"
                                                        title="Eliminar"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </div>
                                            
                                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <label className="text-[10px] uppercase font-bold text-gray-500 tracking-widest pl-1">Vincular a (ID o URL)</label>
                                                    <div className="flex items-center bg-gray-950 rounded-lg px-3 py-2 border border-gray-700">
                                                        <LinkIcon size={14} className="text-gray-500 mr-2" />
                                                        <input 
                                                            type="text" 
                                                            value={navItem.link || ''} 
                                                            onChange={e => updateNavItem(navItem.id, 'link', e.target.value)}
                                                            className="bg-transparent border-none text-white text-xs flex-1 focus:ring-0 p-0 outline-none"
                                                            placeholder="Ej: #podcast, #news, o URL completa"
                                                        />
                                                    </div>
                                                </div>
                                                
                                                <div className="flex items-end pb-1">
                                                    {level === 0 && (
                                                        <button 
                                                            onClick={() => addNavItem(navItem.id)}
                                                            className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-secondary hover:text-white transition-colors bg-secondary/10 px-3 py-1.5 rounded-lg border border-secondary/20"
                                                        >
                                                            <Plus size={14} /> Añadir Sub-Menú
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                            
                                            {navItem.children && navItem.children.length > 0 && (
                                                <div className="bg-gray-950/30 p-2 border-t border-gray-800">
                                                    {navItem.children.map(child => renderItem(child, level + 1))}
                                                </div>
                                            )}
                                        </div>
                                    );
                                    return renderItem(item);
                                })()}
                            </div>
                        ))}

                        {(formData.navigation.items || []).length === 0 && (
                            <div className="text-center py-20 bg-gray-900 rounded-2xl border-2 border-dashed border-gray-700">
                                <Layout size={48} className="mx-auto text-gray-700 mb-4 opacity-30" />
                                <p className="text-gray-400">El menú está vacío. Agrega secciones o enlaces personalizados.</p>
                                <button onClick={() => addNavItem()} className="mt-4 text-primary font-bold hover:underline">Agregar Item</button>
                            </div>
                        )}
                    </div>
                 </div>

                 <div className="bg-blue-900/20 border border-blue-900/50 p-5 rounded-xl flex items-start shadow-inner">
                    <AlertTriangle className="text-blue-400 mr-4 mt-0.5 flex-shrink-0" size={20} />
                    <div className="space-y-2">
                        <p className="text-sm text-blue-100 font-bold">Instrucciones del Menú:</p>
                        <ul className="text-xs text-blue-200/80 space-y-1 list-disc pl-4">
                            <li>Usa el símbolo <strong>#</strong> seguido del nombre de la sección para scroll interno (Ej: <code>#podcast</code>, <code>#news</code>).</li>
                            <li>Usa URLs completas para enlaces externos (Ej: <code>https://google.com</code>).</li>
                            <li>Puedes crear menús desplegables añadiendo "Sub-Menús" a los items principales.</li>
                            <li>El orden de los elementos aquí es el mismo que aparecerá en el sitio.</li>
                        </ul>
                    </div>
                 </div>

                 <SaveAction />
              </div>
            )}

            {activeTab === 'layout' && (
              <div className="space-y-6 animate-fade-in">
                 <SectionHeader 
                    title="Orden y Apariencia de Secciones" 
                    subtitle="Elige qué secciones se muestran en la página web y en qué orden aparecen." 
                 />
                 
                 <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 max-w-3xl">
                    <div className="space-y-3">
                        {(() => {
                            const defaultOrder = ['hero', 'topvideos', 'ribbons', 'podcast', 'program', 'gallery', 'news', 'clients', 'chat', 'contact'];
                            const layoutSections = formData.layout?.sections || defaultOrder.map(id => ({ id, visible: true }));
                            
                            const moveSection = (index: number, dir: 'up' | 'down') => {
                                const newSections = [...layoutSections];
                                if (dir === 'up' && index > 0) {
                                    [newSections[index], newSections[index - 1]] = [newSections[index - 1], newSections[index]];
                                } else if (dir === 'down' && index < newSections.length - 1) {
                                    [newSections[index], newSections[index + 1]] = [newSections[index + 1], newSections[index]];
                                }
                                setFormData(prev => ({...prev, layout: { sections: newSections }}));
                            };

                            const toggleSection = (index: number) => {
                                const newSections = [...layoutSections];
                                newSections[index].visible = !newSections[index].visible;
                                setFormData(prev => ({...prev, layout: { sections: newSections }}));
                            };

                            const getSectionName = (id: string) => {
                                const names: Record<string, string> = {
                                    hero: "Banner / Carrusel",
                                    topvideos: "Más Viral y Comentado",
                                    ribbons: "Cintillos Animados",
                                    podcast: "Podcast / En Vivo",
                                    program: "Programación",
                                    gallery: "Galería de Medios",
                                    news: "Noticias",
                                    clients: "Clientes / Aliados",
                                    chat: "Chat en Vivo",
                                    contact: "Footer central / Contacto"
                                };
                                return names[id] || id;
                            };

                            return layoutSections.map((section, index) => (
                                <div key={section.id} className={`border rounded-xl px-4 py-3 flex items-center justify-between shadow-sm transition-colors ${section.visible ? 'bg-gray-900 border-gray-700' : 'bg-gray-950 border-gray-800 opacity-60'}`}>
                                    <div className="flex items-center gap-4">
                                        <div className="flex flex-col">
                                            <button onClick={() => moveSection(index, 'up')} disabled={index === 0} className={`p-0.5 ${index === 0 ? 'text-gray-800 pointer-events-none' : 'text-gray-500 hover:text-white'}`}><ChevronUp size={16}/></button>
                                            <button onClick={() => moveSection(index, 'down')} disabled={index === layoutSections.length - 1} className={`p-0.5 ${index === layoutSections.length - 1 ? 'text-gray-800 pointer-events-none' : 'text-gray-500 hover:text-white'}`}><ChevronDown size={16}/></button>
                                        </div>
                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${section.visible ? 'bg-primary/20 text-primary' : 'bg-gray-800 text-gray-500'}`}>
                                            <ListOrdered size={16} />
                                        </div>
                                        <span className={`font-bold text-lg md:text-xl lg:text-base ${section.visible ? 'text-white' : 'text-gray-500'}`}>{getSectionName(section.id)}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-sm font-bold uppercase tracking-wider text-gray-500">{section.visible ? 'Visible' : 'Oculto'}</span>
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                checked={section.visible} 
                                                onChange={() => toggleSection(index)}
                                                className="sr-only peer"
                                            />
                                            <div className="w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                        </label>
                                    </div>
                                </div>
                            ));
                        })()}
                    </div>
                 </div>
                 
                 <div className="bg-blue-900/20 border border-blue-900/50 p-5 rounded-xl flex items-start shadow-inner max-w-3xl">
                    <AlertTriangle className="text-blue-400 mr-4 mt-0.5 flex-shrink-0" size={20} />
                    <div className="space-y-2">
                        <p className="text-sm text-blue-100 font-bold">Nota sobre el orden visual</p>
                        <p className="text-xs text-blue-200/80">
                            Cambiar el orden aquí afecta cómo se dibuja el contenido en la página principal, de arriba abajo. Ocultar una sección la elimina completamente del sitio web (aunque siga existiendo en tu menú).
                        </p>
                    </div>
                 </div>
                 <SaveAction />
              </div>
            )}

            {activeTab === 'hero' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader title="Banner de Inicio" subtitle="Gestiona las imágenes deslizantes." action={ <button onClick={addSlide} className="bg-primary text-white px-3 py-2 rounded-lg hover:bg-opacity-90 flex items-center shadow-md text-sm"> <Plus size={16} className="mr-1"/> Agregar Slide </button> } />
                <div className="bg-gray-800 border border-gray-700 p-4 rounded-xl mb-6">
                    <InputGroup label={`Tiempo de Rotación: ${(formData.content.heroInterval / 1000).toFixed(1)} segundos`}>
                        <div className="flex items-center gap-4">
                            <span className="text-xs font-bold text-gray-500">2s</span>
                            <input type="range" min="2000" max="15000" step="500" value={formData.content.heroInterval || 5000} onChange={(e) => setFormData(prev => ({...prev, content: { ...prev.content, heroInterval: parseInt(e.target.value) }}))} className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary" />
                            <span className="text-xs font-bold text-gray-500">15s</span>
                        </div>
                    </InputGroup>
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    {formData.content.hero.map((slide, index) => (
                        <CompactHeroSlide 
                            key={slide.id} 
                            slide={slide} 
                            index={index} 
                            total={formData.content.hero.length}
                            isCollapsed={!!collapsedItems[slide.id]}
                            onUpdate={(field, val) => updateSlide(slide.id, field, val)} 
                            onRemove={() => removeSlide(slide.id)} 
                            onMoveUp={() => setFormData(prev => ({...prev, content: {...prev.content, hero: moveArrayItem(prev.content.hero, index, 'up')}}))}
                            onMoveDown={() => setFormData(prev => ({...prev, content: {...prev.content, hero: moveArrayItem(prev.content.hero, index, 'down')}}))}
                            onToggleCollapse={(e) => toggleCollapse(slide.id, e)}
                        />
                    ))}
                </div>
                <SaveAction />
              </div>
            )}

            {/* Advertising / Publicidad Lateral Tab */}
            {activeTab === 'advertising' && (
              <div className="space-y-8 animate-fade-in">
                <SectionHeader 
                  title="Panel de Publicidad Lateral" 
                  subtitle="Configura banners publicitarios (verticales o cuadrados), en imagen única, GIF animado o Slider con varias imágenes rotando en un solo espacio." 
                  action={
                    <button 
                      onClick={() => {
                        const newBanner: AdBannerItem = {
                          id: uuidv4(),
                          title: "Nuevo Banner Publicitario",
                          imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?q=80&w=800&auto=format&fit=crop",
                          linkUrl: "https://wa.me/584241555789",
                          format: "vertical",
                          active: true,
                          displayMode: "single",
                          slides: [],
                          sliderIntervalSeconds: 4,
                        };
                        setFormData(prev => ({
                          ...prev,
                          advertising: {
                            ...(prev.advertising || { enabled: true, position: 'left', title: 'Publicidad & Aliados', banners: [] }),
                            banners: [...(prev.advertising?.banners || []), newBanner]
                          }
                        }));
                      }} 
                      className="bg-primary text-white px-4 py-2.5 rounded-xl hover:bg-opacity-90 flex items-center shadow-lg shadow-purple-900/30 text-sm font-bold gap-2"
                    >
                      <Plus size={18} />
                      <span>Agregar Banner</span>
                    </button>
                  } 
                />

                {/* Main Settings Card */}
                <div className="bg-gray-800/80 border border-gray-700/80 p-6 rounded-2xl shadow-xl space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Enable Toggle */}
                    <div className="flex items-center justify-between p-4 bg-gray-900/60 rounded-xl border border-gray-700">
                      <div>
                        <h4 className="text-sm font-bold text-white">Activar Panel de Publicidad</h4>
                        <p className="text-xs text-gray-400">Muestra los banners publicitarios en la página pública</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input 
                          type="checkbox" 
                          checked={formData.advertising?.enabled !== false} 
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            advertising: {
                              ...(prev.advertising || { position: 'left', title: 'Publicidad & Aliados', banners: [] }),
                              enabled: e.target.checked
                            }
                          }))}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                      </label>
                    </div>

                    {/* Position: Left vs Right */}
                    <div className="p-4 bg-gray-900/60 rounded-xl border border-gray-700 space-y-2">
                      <label className="text-sm font-bold text-white block">Posición del Panel en Pantalla</label>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            advertising: {
                              ...(prev.advertising || { enabled: true, title: 'Publicidad & Aliados', banners: [] }),
                              position: 'left'
                            }
                          }))}
                          className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                            (formData.advertising?.position || 'left') === 'left'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500 shadow-lg shadow-amber-500/10'
                              : 'bg-gray-800 text-gray-400 border-gray-700 hover:text-white'
                          }`}
                        >
                          <AlignLeft size={16} />
                          <span>Lado Izquierdo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            advertising: {
                              ...(prev.advertising || { enabled: true, title: 'Publicidad & Aliados', banners: [] }),
                              position: 'right'
                            }
                          }))}
                          className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                            formData.advertising?.position === 'right'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500 shadow-lg shadow-amber-500/10'
                              : 'bg-gray-800 text-gray-400 border-gray-700 hover:text-white'
                          }`}
                        >
                          <AlignRight size={16} />
                          <span>Lado Derecho</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Title of Block */}
                  <InputGroup label="Título de la Sección de Publicidad">
                    <input 
                      type="text" 
                      value={formData.advertising?.title || 'Publicidad & Aliados'} 
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        advertising: {
                          ...(prev.advertising || { enabled: true, position: 'left', banners: [] }),
                          title: e.target.value
                        }
                      }))}
                      placeholder="Ej. Publicidad & Aliados" 
                      className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none" 
                    />
                  </InputGroup>
                </div>

                {/* Banners List */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <span>Banners Publicitarios ({formData.advertising?.banners?.length || 0})</span>
                    </h3>
                  </div>

                  {(!formData.advertising?.banners || formData.advertising.banners.length === 0) ? (
                    <div className="p-8 text-center bg-gray-800/40 border border-dashed border-gray-700 rounded-2xl">
                      <RectangleVertical size={40} className="mx-auto text-gray-500 mb-3" />
                      <p className="text-sm text-gray-400">No hay banners publicitarios agregados.</p>
                      <button
                        onClick={() => {
                          const newBanner: AdBannerItem = {
                            id: uuidv4(),
                            title: "Espacio Publicitario",
                            imageUrl: "https://images.unsplash.com/photo-1557804506-669a67965ba0?q=80&w=800&auto=format&fit=crop",
                            linkUrl: "https://wa.me/584241555789",
                            format: "vertical",
                            active: true,
                            displayMode: "single",
                            slides: [],
                            sliderIntervalSeconds: 4,
                          };
                          setFormData(prev => ({
                            ...prev,
                            advertising: {
                              ...(prev.advertising || { enabled: true, position: 'left', title: 'Publicidad & Aliados', banners: [] }),
                              banners: [newBanner]
                            }
                          }));
                        }}
                        className="mt-3 text-xs font-bold text-amber-400 hover:text-amber-300 underline"
                      >
                        Crear primer banner de publicidad
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                      {formData.advertising.banners.map((banner, bIdx) => {
                        const isSliderMode = banner.displayMode === 'slider';
                        const slidesList: AdBannerSlide[] = banner.slides || [];

                        const updateBanner = (patch: Partial<AdBannerItem>) => {
                          const updated = [...(formData.advertising?.banners || [])];
                          updated[bIdx] = { ...updated[bIdx], ...patch };
                          setFormData(prev => ({
                            ...prev,
                            advertising: {
                              ...(prev.advertising || { enabled: true, position: 'left', title: 'Publicidad', banners: [] }),
                              banners: updated
                            }
                          }));
                        };

                        const handleMultiSlideUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
                          const files = e.target.files;
                          if (!files || files.length === 0) return;
                          const added: AdBannerSlide[] = [];
                          for (let i = 0; i < files.length; i++) {
                            try {
                              const uploadedUrl = await uploadFileToStorage(files[i], 'ad_banners');
                              added.push({
                                id: uuidv4(),
                                imageUrl: uploadedUrl,
                                linkUrl: '',
                                caption: ''
                              });
                            } catch (err) {
                              console.error('Error uploading banner slide:', err);
                            }
                          }
                          if (added.length > 0) {
                            updateBanner({
                              displayMode: 'slider',
                              slides: [...slidesList, ...added]
                            });
                          }
                          e.target.value = '';
                        };

                        return (
                        <div key={banner.id} className="p-5 bg-gray-800/90 border border-gray-700 rounded-2xl shadow-lg space-y-4 relative group">
                          {/* Top Controls */}
                          <div className="flex items-center justify-between border-b border-gray-700/60 pb-3">
                            <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5 flex-wrap">
                              <span>Banner #{bIdx + 1}</span>
                              <span className="text-[10px] bg-gray-700 text-gray-300 px-2 py-0.5 rounded-full font-mono">
                                {banner.format === 'vertical' ? 'Vertical' : 'Cuadrado'}
                              </span>
                              {isSliderMode && (
                                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-bold">
                                  Slider ({slidesList.length})
                                </span>
                              )}
                            </span>

                            <div className="flex items-center gap-3">
                              <label className="flex items-center gap-1.5 text-xs text-gray-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={banner.active !== false}
                                  onChange={(e) => updateBanner({ active: e.target.checked })}
                                  className="h-4 w-4 accent-emerald-500 rounded"
                                />
                                <span className={banner.active !== false ? 'text-emerald-400 font-bold' : 'text-gray-500'}>
                                  {banner.active !== false ? 'Activo' : 'Pausado'}
                                </span>
                              </label>

                              <button
                                onClick={() => {
                                  const updated = formData.advertising?.banners.filter((_, idx) => idx !== bIdx) || [];
                                  setFormData(prev => ({ ...prev, advertising: { ...(prev.advertising || { enabled: true, position: 'left', title: 'Publicidad', banners: [] }), banners: updated } }));
                                }}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                title="Eliminar banner"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>

                          {/* Format & Display Mode Selectors */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-gray-300">Formato</label>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => updateBanner({ format: 'vertical' })}
                                  className={`flex items-center justify-center gap-1.5 p-2 rounded-xl border text-xs font-bold transition-all ${
                                    banner.format === 'vertical'
                                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                                      : 'bg-gray-900 border-gray-700 text-gray-400 hover:text-white'
                                  }`}
                                >
                                  <RectangleVertical size={14} />
                                  <span>Vertical</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => updateBanner({ format: 'square' })}
                                  className={`flex items-center justify-center gap-1.5 p-2 rounded-xl border text-xs font-bold transition-all ${
                                    banner.format === 'square'
                                      ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                                      : 'bg-gray-900 border-gray-700 text-gray-400 hover:text-white'
                                  }`}
                                >
                                  <Grid size={14} />
                                  <span>Cuadrado</span>
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-gray-300">Modo de Publicación</label>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => updateBanner({ displayMode: 'single' })}
                                  className={`flex items-center justify-center gap-1.5 p-2 rounded-xl border text-xs font-bold transition-all ${
                                    !isSliderMode
                                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                                      : 'bg-gray-900 border-gray-700 text-gray-400 hover:text-white'
                                  }`}
                                >
                                  <ImageIcon size={14} />
                                  <span>1 Imagen / GIF</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    const seededSlides =
                                      slidesList.length > 0
                                        ? slidesList
                                        : banner.imageUrl
                                          ? [{ id: uuidv4(), imageUrl: banner.imageUrl, linkUrl: '', caption: '' }]
                                          : [];
                                    updateBanner({
                                      displayMode: 'slider',
                                      slides: seededSlides,
                                      sliderIntervalSeconds: banner.sliderIntervalSeconds || 4,
                                    });
                                  }}
                                  className={`flex items-center justify-center gap-1.5 p-2 rounded-xl border text-xs font-bold transition-all ${
                                    isSliderMode
                                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300'
                                      : 'bg-gray-900 border-gray-700 text-gray-400 hover:text-white'
                                  }`}
                                >
                                  <Sparkles size={14} />
                                  <span>Slider Multi-Imagen</span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Title */}
                          <InputGroup label="Nombre o Título del Anunciante" className="mb-2">
                            <input
                              type="text"
                              value={banner.title}
                              onChange={(e) => updateBanner({ title: e.target.value })}
                              placeholder="Ej. Tienda Deportiva / Promoción Especial"
                              className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-xl text-xs focus:border-amber-400 focus:outline-none"
                            />
                          </InputGroup>

                          {/* Single Image/GIF Mode vs Slider Multi-Image/GIF Mode */}
                          {!isSliderMode ? (
                            <MediaUploader
                              label={`Imagen o GIF Animado (${banner.format === 'vertical' ? 'Vertical 300x600' : 'Cuadrado 300x300'})`}
                              value={banner.imageUrl}
                              onChange={(val) => updateBanner({ imageUrl: val })}
                              type="image"
                            />
                          ) : (
                            <div className="bg-gray-900/70 border border-indigo-500/30 rounded-2xl p-4 space-y-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800 pb-3">
                                <div>
                                  <h4 className="text-xs font-black uppercase tracking-wider text-indigo-300">
                                    Imágenes y GIFs del Slider ({slidesList.length})
                                  </h4>
                                  <p className="text-[11px] text-gray-400">
                                    Acepta JPG, PNG, WEBP y GIFs animados. Rotan automáticamente en un solo banner.
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <label className="text-[11px] text-gray-400 whitespace-nowrap">Segundos:</label>
                                  <input
                                    type="number"
                                    min={2}
                                    max={30}
                                    value={banner.sliderIntervalSeconds || 4}
                                    onChange={(e) =>
                                      updateBanner({
                                        sliderIntervalSeconds: Math.max(2, parseInt(e.target.value, 10) || 4),
                                      })
                                    }
                                    className="w-14 bg-gray-800 border border-gray-700 text-white text-xs text-center rounded-lg py-1 font-bold"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBanner({
                                      slides: [
                                        ...slidesList,
                                        { id: uuidv4(), imageUrl: '', linkUrl: '', caption: '' },
                                      ],
                                    })
                                  }
                                  className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                                >
                                  <Plus size={14} />
                                  <span>Agregar Imagen / GIF</span>
                                </button>

                                <label className="cursor-pointer px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition-colors">
                                  <Upload size={14} />
                                  <span>Subir Varios (PC / GIFs)</span>
                                  <input
                                    type="file"
                                    accept="image/*,.gif"
                                    multiple
                                    onChange={handleMultiSlideUpload}
                                    className="hidden"
                                  />
                                </label>
                              </div>

                              {slidesList.length === 0 ? (
                                <p className="text-xs text-gray-500 italic text-center py-4">
                                  Agrega 2 o más imágenes/GIFs para activar el slider en este banner.
                                </p>
                              ) : (
                                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
                                  {slidesList.map((slide, sIdx) => {
                                    const updateSlide = (patch: Partial<AdBannerSlide>) => {
                                      const nextSlides = [...slidesList];
                                      nextSlides[sIdx] = { ...nextSlides[sIdx], ...patch };
                                      updateBanner({
                                        slides: nextSlides,
                                        imageUrl: nextSlides[0]?.imageUrl || banner.imageUrl,
                                      });
                                    };

                                    const moveSlide = (dir: -1 | 1) => {
                                      const target = sIdx + dir;
                                      if (target < 0 || target >= slidesList.length) return;
                                      const nextSlides = [...slidesList];
                                      const [moved] = nextSlides.splice(sIdx, 1);
                                      nextSlides.splice(target, 0, moved);
                                      updateBanner({ slides: nextSlides });
                                    };

                                    return (
                                      <div
                                        key={slide.id}
                                        className="p-3 bg-gray-800/80 border border-gray-700 rounded-xl space-y-2.5"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[11px] font-bold text-indigo-300">
                                            Imagen / GIF #{sIdx + 1}
                                          </span>
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => moveSlide(-1)}
                                              disabled={sIdx === 0}
                                              className="p-1 text-gray-400 hover:text-white disabled:opacity-30"
                                              title="Subir"
                                            >
                                              <ChevronUp size={14} />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => moveSlide(1)}
                                              disabled={sIdx === slidesList.length - 1}
                                              className="p-1 text-gray-400 hover:text-white disabled:opacity-30"
                                              title="Bajar"
                                            >
                                              <ChevronDown size={14} />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateBanner({
                                                  slides: slidesList.filter((_, i) => i !== sIdx),
                                                })
                                              }
                                              className="p-1 text-gray-400 hover:text-red-400"
                                              title="Quitar imagen"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-3">
                                          <div className="w-16 h-16 rounded-lg bg-gray-900 border border-gray-700 overflow-hidden flex-shrink-0 flex items-center justify-center relative">
                                            {slide.imageUrl ? (
                                              <img
                                                src={resolveDirectImageUrl(slide.imageUrl)}
                                                alt={slide.caption || `Slide ${sIdx + 1}`}
                                                className="w-full h-full object-cover"
                                                referrerPolicy="no-referrer"
                                              />
                                            ) : (
                                              <ImageIcon size={20} className="text-gray-600" />
                                            )}
                                          </div>

                                          <div className="flex-1 min-w-0 space-y-2">
                                            <div className="flex items-center gap-2">
                                              <input
                                                type="text"
                                                value={slide.imageUrl}
                                                onChange={(e) => updateSlide({ imageUrl: e.target.value })}
                                                placeholder="URL de imagen o GIF animado (https://...)"
                                                className="flex-1 min-w-0 bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded-lg text-xs focus:border-indigo-400 focus:outline-none"
                                              />
                                              <label className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-gray-700 hover:bg-gray-600 text-white text-[11px] font-bold flex items-center gap-1 flex-shrink-0">
                                                <Upload size={12} />
                                                <span>PC</span>
                                                <input
                                                  type="file"
                                                  accept="image/*,.gif"
                                                  onChange={async (e) => {
                                                    const f = e.target.files?.[0];
                                                    if (!f) return;
                                                    const uploaded = await uploadFileToStorage(f, 'ad_banners');
                                                    updateSlide({ imageUrl: uploaded });
                                                    e.target.value = '';
                                                  }}
                                                  className="hidden"
                                                />
                                              </label>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                              <input
                                                type="text"
                                                value={slide.caption || ''}
                                                onChange={(e) => updateSlide({ caption: e.target.value })}
                                                placeholder="Título opcional de esta imagen"
                                                className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded-lg text-[11px] focus:border-indigo-400 focus:outline-none"
                                              />
                                              <input
                                                type="text"
                                                value={slide.linkUrl || ''}
                                                onChange={(e) => updateSlide({ linkUrl: e.target.value })}
                                                placeholder="Enlace opcional (si es distinto)"
                                                className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded-lg text-[11px] focus:border-indigo-400 focus:outline-none"
                                              />
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Target Link */}
                          <InputGroup label="Enlace Principal al hacer Clic (WhatsApp o Web del Cliente)">
                            <div className="relative">
                              <input
                                type="text"
                                value={banner.linkUrl || ''}
                                onChange={(e) => updateBanner({ linkUrl: e.target.value })}
                                placeholder="https://wa.me/584241555789 o https://empresa.com"
                                className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 pl-8 rounded-xl text-xs focus:border-amber-400 focus:outline-none"
                              />
                              <LinkIcon size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                            </div>
                          </InputGroup>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <SaveAction />
              </div>
            )}

            {/* Song Request WhatsApp Tab */}
            {activeTab === 'songrequest' && (
              <div className="space-y-8 animate-fade-in">
                <SectionHeader 
                  title="Pedidos de Canciones por WhatsApp" 
                  subtitle="Configura el formulario interactivo, el número oficial y el campo de Zona / Municipio para tus oyentes."
                />

                <div className="bg-gray-800/80 border border-gray-700/80 p-6 rounded-2xl shadow-xl space-y-6">
                  {/* Enable Switch */}
                  <div className="flex items-center justify-between p-4 bg-gray-900/60 rounded-xl border border-gray-700">
                    <div>
                      <h4 className="text-sm font-bold text-white">Activar Formulario al lado del Reproductor</h4>
                      <p className="text-xs text-gray-400">Permite a los oyentes pedir canciones directamente por WhatsApp</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={formData.songRequest?.enabled !== false} 
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          songRequest: {
                            ...(prev.songRequest || { title: 'Pide tu Canción', whatsappNumber: '0424 1555789' }),
                            enabled: e.target.checked
                          }
                        }))}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>

                  {/* WhatsApp Number & Title */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <InputGroup label="Número de WhatsApp para Pedidos">
                        <div className="relative">
                          <input
                            type="text"
                            value={formData.songRequest?.whatsappNumber || '0424 1555789'}
                            onChange={(e) => setFormData(prev => ({
                              ...prev,
                              songRequest: {
                                ...(prev.songRequest || { enabled: true, title: 'Pide tu Canción' }),
                                whatsappNumber: e.target.value
                              }
                            }))}
                            placeholder="0424 1555789"
                            className="w-full bg-gray-900 border border-gray-700 text-emerald-400 font-mono font-bold p-3 pl-10 rounded-xl focus:border-emerald-500 focus:outline-none"
                          />
                          <MessageCircle size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400" />
                        </div>
                      </InputGroup>
                      <p className="text-xs text-gray-400">
                        Ejemplo: <strong className="text-white">0424 1555789</strong>. Se normaliza automáticamente al formato internacional de WhatsApp.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <InputGroup label="Título del Formulario">
                        <input
                          type="text"
                          value={formData.songRequest?.title || 'Pide tu Canción'}
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            songRequest: {
                              ...(prev.songRequest || { enabled: true, whatsappNumber: '0424 1555789' }),
                              title: e.target.value
                            }
                          }))}
                          placeholder="Ej. Pide tu Canción"
                          className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                        />
                      </InputGroup>

                      <InputGroup label="Subtítulo / Etiqueta WhatsApp">
                        <input
                          type="text"
                          value={formData.songRequest?.subtitle || 'Directo al WhatsApp:'}
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            songRequest: {
                              ...(prev.songRequest || { enabled: true, whatsappNumber: '0424 1555789' }),
                              subtitle: e.target.value
                            }
                          }))}
                          placeholder="Ej. Directo al WhatsApp:"
                          className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                        />
                      </InputGroup>
                    </div>
                  </div>
                </div>

                {/* Location / Zona / Municipio Configuration */}
                <div className="bg-gray-800/80 border border-emerald-500/30 p-6 rounded-2xl shadow-xl space-y-6">
                  <div className="flex items-center gap-3 border-b border-gray-700 pb-4">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                      <MapPin size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Lugar / Zona / Municipio del Oyente</h3>
                      <p className="text-xs text-gray-400">Permite saber desde qué sector, ciudad o municipio te escriben al aire.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex items-center justify-between p-4 bg-gray-900/60 rounded-xl border border-gray-700">
                      <div>
                        <h4 className="text-sm font-bold text-white">Mostrar campo Zona / Municipio</h4>
                        <p className="text-xs text-gray-400">Incluye el campo de ubicación en el formulario público</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.songRequest?.showLocationField !== false}
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            songRequest: {
                              ...(prev.songRequest || { enabled: true, whatsappNumber: '0424 1555789' }),
                              showLocationField: e.target.checked
                            }
                          }))}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-900/60 rounded-xl border border-gray-700">
                      <div>
                        <h4 className="text-sm font-bold text-white">Hacer Campo Obligatorio</h4>
                        <p className="text-xs text-gray-400">Exigir que indiquen su zona/municipio antes de enviar</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(formData.songRequest?.requireLocation)}
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            songRequest: {
                              ...(prev.songRequest || { enabled: true, whatsappNumber: '0424 1555789' }),
                              requireLocation: e.target.checked
                            }
                          }))}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <InputGroup label="Etiqueta del Campo">
                      <input
                        type="text"
                        value={formData.songRequest?.locationLabel ?? 'Lugar / Zona / Municipio'}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          songRequest: {
                            ...(prev.songRequest || { enabled: true, whatsappNumber: '0424 1555789' }),
                            locationLabel: e.target.value
                          }
                        }))}
                        placeholder="Lugar / Zona / Municipio"
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-emerald-400 focus:outline-none"
                      />
                    </InputGroup>

                    <InputGroup label="Texto de Ejemplo (Placeholder)">
                      <input
                        type="text"
                        value={formData.songRequest?.locationPlaceholder ?? 'Ej. Valencia, Naguanagua, San Diego, Tocuyito...'}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          songRequest: {
                            ...(prev.songRequest || { enabled: true, whatsappNumber: '0424 1555789' }),
                            locationPlaceholder: e.target.value
                          }
                        }))}
                        placeholder="Ej. Valencia, Naguanagua, San Diego..."
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-emerald-400 focus:outline-none"
                      />
                    </InputGroup>
                  </div>

                  <InputGroup label="Botones de Zonas / Municipios Sugeridos (separados por coma)">
                    <input
                      type="text"
                      value={formData.songRequest?.suggestedLocations ?? 'Valencia, Naguanagua, San Diego, Guacara, Los Guayos, Tocuyito'}
                      onChange={(e) => setFormData(prev => ({
                        ...prev,
                        songRequest: {
                          ...(prev.songRequest || { enabled: true, whatsappNumber: '0424 1555789' }),
                          suggestedLocations: e.target.value
                        }
                      }))}
                      placeholder="Valencia, Naguanagua, San Diego, Guacara (dejar vacío para ocultar botones rápidos)"
                      className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-emerald-400 focus:outline-none"
                    />
                  </InputGroup>

                  {/* WhatsApp Message Preview */}
                  <div className="bg-gray-950/80 border border-gray-700/80 rounded-xl p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2">
                      Vista Previa del Mensaje que llega a Cabina:
                    </p>
                    <pre className="text-xs text-gray-300 font-sans whitespace-pre-wrap leading-relaxed">
{`🎶 ¡HOLA BUENÍSIMA RADIO! 🎶
📻 Quiero pedir una canción para escuchar en vivo:

👤 Nombre: Carlos Pérez
${formData.songRequest?.showLocationField !== false ? '📍 Zona / Municipio: Naguanagua\n' : ''}🎵 Canción y Artista: Juanes - La Camisa Negra
💌 Dedicatoria: Un saludo para todos en sintonía`}
                    </pre>
                  </div>
                </div>

                <SaveAction />
              </div>
            )}

            {/* Live Push Notifications Tab */}
            {activeTab === 'push' && (
              <div className="space-y-8 animate-fade-in">
                <SectionHeader
                  title="Notificaciones Push En Vivo"
                  subtitle="Envía alertas instantáneas a celulares y navegadores (incluso en segundo plano) para anunciar estrenos, concursos, sorteos o programas en vivo."
                />

                {/* Mobile & Browser Web Push Subscribers Card */}
                <div className="bg-gray-800/80 border border-sky-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center flex-shrink-0">
                      <Smartphone size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-white">Suscriptores Web Push (Celulares y PC)</h4>
                        <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                          {pushSubscriberCount === null ? 'Cargando...' : `${pushSubscriberCount} dispositivo(s) activo(s)`}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-1">
                        Las alertas Web Push con Service Worker llegan a Android e iOS (PWA) aunque la pantalla esté apagada o el navegador cerrado.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={fetchPushStats}
                      disabled={loadingPushStats}
                      className="px-3 py-2 rounded-xl bg-gray-900 hover:bg-gray-700 border border-gray-600 text-xs font-bold text-gray-200 flex items-center gap-1.5 transition-colors disabled:opacity-60"
                    >
                      <RefreshCw size={13} className={loadingPushStats ? 'animate-spin' : ''} />
                      <span>Actualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setPushSendStatus('sending');
                        setPushFeedbackMsg('');
                        try {
                          const res = await fetch('/api/push/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                          const data = await res.json();
                          if (typeof data?.totalSubscribers === 'number') setPushSubscriberCount(data.totalSubscribers);
                          setPushSendStatus('sent');
                          setPushFeedbackMsg(`Prueba Push ejecutada: ${data?.sent || 0} enviado(s), ${data?.failed || 0} fallido(s) de ${data?.totalSubscribers || 0} suscriptor(es).`);
                        } catch {
                          setPushSendStatus('error');
                          setPushFeedbackMsg('No se pudo contactar al servidor Web Push para la prueba.');
                        }
                      }}
                      className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow"
                    >
                      <Bell size={13} />
                      <span>Probar Push Móvil</span>
                    </button>
                  </div>
                </div>

                {/* Active Broadcast Status Banner */}
                {formData.pushNotifications?.activeNotification?.active && (
                  <div className="bg-gradient-to-r from-emerald-950/80 to-gray-900 border border-emerald-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
                        <BellRing size={20} className="animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full">
                            Alerta Activa Ahora
                          </span>
                          <span className="text-xs text-gray-400">
                            {new Date(formData.pushNotifications.activeNotification.sentAt).toLocaleTimeString()}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white mt-1">
                          {formData.pushNotifications.activeNotification.title}
                        </h4>
                        <p className="text-xs text-gray-300">
                          {formData.pushNotifications.activeNotification.message}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearActivePush}
                      className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/30 border border-red-500/30 text-red-300 text-xs font-bold transition-colors flex items-center gap-1.5 self-start sm:self-center"
                    >
                      <X size={14} />
                      <span>Desactivar Alerta Activa</span>
                    </button>
                  </div>
                )}

                {/* 1. Composer: Send Live Push Now */}
                <div className="bg-gray-800/80 border border-amber-500/30 p-6 rounded-2xl shadow-xl space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-700 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-slate-950 flex items-center justify-center shadow-lg">
                        <Send size={20} />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-white">Enviar Notificación En Vivo Ahora</h3>
                        <p className="text-xs text-gray-400">Se muestra al instante en pantalla y como notificación push del navegador.</p>
                      </div>
                    </div>

                    {/* Quick Radio Engagement Templates */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPushDraft(prev => ({
                          ...prev,
                          category: 'live',
                          badgeText: 'EN VIVO',
                          title: '¡Ya estamos AL AIRE con el show!',
                          message: 'Conéctate ahora, envía tus saludos y pide tu canción favorita por WhatsApp.',
                          actionLabel: 'Ir al Reproductor',
                          actionUrl: '#hero'
                        }))}
                        className="text-xs bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 px-2.5 py-1.5 rounded-lg font-semibold transition-colors"
                      >
                        🎙️ Programa en Vivo
                      </button>
                      <button
                        type="button"
                        onClick={() => setPushDraft(prev => ({
                          ...prev,
                          category: 'contest',
                          badgeText: 'CONCURSO',
                          title: '🎁 ¡Concurso Relámpago en Cabina!',
                          message: 'Participa ahora enviando tu mensaje con tu nombre y municipio al WhatsApp.',
                          actionLabel: 'Participar Ahora',
                          actionUrl: '#hero'
                        }))}
                        className="text-xs bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 px-2.5 py-1.5 rounded-lg font-semibold transition-colors"
                      >
                        🎁 Concurso
                      </button>
                      <button
                        type="button"
                        onClick={() => setPushDraft(prev => ({
                          ...prev,
                          category: 'promo',
                          badgeText: 'ESTRENO',
                          title: '🔥 ¡Estreno Exclusivo en Buenísima!',
                          message: 'Escucha lo más nuevo que está sonando ahora mismo en nuestra señal.',
                          actionLabel: 'Ver Programación',
                          actionUrl: '#program'
                        }))}
                        className="text-xs bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 px-2.5 py-1.5 rounded-lg font-semibold transition-colors"
                      >
                        🎵 Estreno
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <InputGroup label="Categoría Visual">
                      <select
                        value={pushDraft.category}
                        onChange={(e) => setPushDraft(prev => ({ ...prev, category: e.target.value as PushCategory }))}
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                      >
                        <option value="live">🔴 En Vivo (Programa / Transmisión)</option>
                        <option value="contest">🎁 Concurso / Premio</option>
                        <option value="promo">✨ Promo / Estreno Musical</option>
                        <option value="news">📰 Noticia de Última Hora</option>
                        <option value="alert">📣 Aviso General</option>
                      </select>
                    </InputGroup>

                    <InputGroup label="Etiqueta Badge (Opcional)">
                      <input
                        type="text"
                        value={pushDraft.badgeText}
                        onChange={(e) => setPushDraft(prev => ({ ...prev, badgeText: e.target.value }))}
                        placeholder="Ej. EN VIVO, SORTEO, HOY"
                        maxLength={24}
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                      />
                    </InputGroup>

                    <InputGroup label="Duración en pantalla (segundos)">
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={pushDraft.durationSeconds}
                        onChange={(e) => setPushDraft(prev => ({ ...prev, durationSeconds: Number(e.target.value) || 18 }))}
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                      />
                    </InputGroup>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <InputGroup label="Título de la Notificación *">
                      <input
                        type="text"
                        value={pushDraft.title}
                        onChange={(e) => setPushDraft(prev => ({ ...prev, title: e.target.value }))}
                        placeholder="Ej. ¡Gana entradas participando ahora!"
                        maxLength={120}
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                      />
                    </InputGroup>

                    <div className="grid grid-cols-2 gap-3">
                      <InputGroup label="Texto del Botón (CTA)">
                        <input
                          type="text"
                          value={pushDraft.actionLabel}
                          onChange={(e) => setPushDraft(prev => ({ ...prev, actionLabel: e.target.value }))}
                          placeholder="Escuchar Ahora"
                          maxLength={40}
                          className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                        />
                      </InputGroup>

                      <InputGroup label="Destino al hacer clic">
                        <input
                          type="text"
                          value={pushDraft.actionUrl}
                          onChange={(e) => setPushDraft(prev => ({ ...prev, actionUrl: e.target.value }))}
                          placeholder="#hero, #podcast, #program o URL"
                          className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                        />
                      </InputGroup>
                    </div>
                  </div>

                  <InputGroup label="Mensaje para los Visitantes *">
                    <textarea
                      rows={3}
                      value={pushDraft.message}
                      onChange={(e) => setPushDraft(prev => ({ ...prev, message: e.target.value }))}
                      placeholder="Escribe un mensaje atractivo para enganchar a tu audiencia en vivo..."
                      maxLength={350}
                      className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl focus:border-amber-400 focus:outline-none"
                    />
                  </InputGroup>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                    <MediaUploader
                      label="Imagen / Miniatura de la Alerta (Opcional)"
                      value={pushDraft.imageUrl}
                      onChange={(val) => setPushDraft(prev => ({ ...prev, imageUrl: val }))}
                      type="image"
                    />

                    <div className="space-y-4">
                      <label className="flex items-center justify-between p-3.5 bg-gray-900/70 rounded-xl border border-gray-700 cursor-pointer">
                        <div>
                          <span className="text-sm font-bold text-white block">Reproducir sonido de aviso</span>
                          <span className="text-xs text-gray-400">Suena un tono suave cuando aparece la tarjeta en vivo</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={pushDraft.playSound}
                          onChange={(e) => setPushDraft(prev => ({ ...prev, playSound: e.target.checked }))}
                          className="h-5 w-5 accent-amber-500 rounded"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={pushSendStatus === 'sending'}
                        onClick={() => handleSendLivePush()}
                        className="w-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3.5 px-6 rounded-xl shadow-lg shadow-amber-900/30 flex items-center justify-center gap-2 transition-all transform active:scale-98 disabled:opacity-60"
                      >
                        {pushSendStatus === 'sending' ? (
                          <Loader2 size={18} className="animate-spin" />
                        ) : (
                          <Send size={18} />
                        )}
                        <span>
                          {pushSendStatus === 'sending' ? 'Enviando a todos los oyentes...' : 'Enviar Notificación Push En Vivo'}
                        </span>
                      </button>

                      {pushFeedbackMsg && (
                        <div className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border ${
                          pushSendStatus === 'error'
                            ? 'bg-red-950/60 border-red-500/40 text-red-300'
                            : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                        }`}>
                          {pushFeedbackMsg}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Opt-In & General Push Settings */}
                <div className="bg-gray-800/80 border border-gray-700/80 p-6 rounded-2xl shadow-xl space-y-6">
                  <h3 className="text-base font-bold text-white border-b border-gray-700 pb-3 flex items-center gap-2">
                    <Bell size={18} className="text-amber-400" />
                    <span>Configuración de Invitación y Alertas del Navegador</span>
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex items-center justify-between p-4 bg-gray-900/60 rounded-xl border border-gray-700">
                      <div>
                        <h4 className="text-sm font-bold text-white">Sistema Push Habilitado</h4>
                        <p className="text-xs text-gray-400">Permite mostrar notificaciones en vivo en la web pública</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.pushNotifications?.enabled !== false}
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            pushNotifications: {
                              ...(prev.pushNotifications || { enabled: true, showOptInPrompt: true }),
                              enabled: e.target.checked
                            }
                          }))}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-gray-900/60 rounded-xl border border-gray-700">
                      <div>
                        <h4 className="text-sm font-bold text-white">Mostrar Aviso de Suscripción</h4>
                        <p className="text-xs text-gray-400">Invita a los visitantes nuevos a activar alertas del navegador</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.pushNotifications?.showOptInPrompt !== false}
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            pushNotifications: {
                              ...(prev.pushNotifications || { enabled: true, showOptInPrompt: true }),
                              showOptInPrompt: e.target.checked
                            }
                          }))}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <InputGroup label="Título del Aviso de Invitación">
                      <input
                        type="text"
                        value={formData.pushNotifications?.optInTitle ?? '¡Activa las Alertas En Vivo!'}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          pushNotifications: {
                            ...(prev.pushNotifications || { enabled: true, showOptInPrompt: true }),
                            optInTitle: e.target.value
                          }
                        }))}
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl"
                      />
                    </InputGroup>

                    <InputGroup label="Descripción Corta del Aviso">
                      <input
                        type="text"
                        value={formData.pushNotifications?.optInSubtitle ?? 'Entérate al instante de estrenos, concursos, saludos y programas en vivo.'}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          pushNotifications: {
                            ...(prev.pushNotifications || { enabled: true, showOptInPrompt: true }),
                            optInSubtitle: e.target.value
                          }
                        }))}
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl"
                      />
                    </InputGroup>

                    <InputGroup label="Texto del Botón de Activar">
                      <input
                        type="text"
                        value={formData.pushNotifications?.optInButtonText ?? 'Activar Alertas'}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          pushNotifications: {
                            ...(prev.pushNotifications || { enabled: true, showOptInPrompt: true }),
                            optInButtonText: e.target.value
                          }
                        }))}
                        className="w-full bg-gray-900 border border-gray-700 text-white p-3 rounded-xl"
                      />
                    </InputGroup>
                  </div>

                  <MediaUploader
                    label="Logo / Ícono por Defecto para Notificaciones"
                    value={formData.pushNotifications?.defaultIconUrl || ''}
                    onChange={(val) => setFormData(prev => ({
                      ...prev,
                      pushNotifications: {
                        ...(prev.pushNotifications || { enabled: true, showOptInPrompt: true }),
                        defaultIconUrl: val
                      }
                    }))}
                    type="image"
                  />

                  <SaveAction />
                </div>

                {/* 3. Recent History */}
                <div className="bg-gray-800/80 border border-gray-700/80 p-6 rounded-2xl shadow-xl space-y-4">
                  <div className="flex items-center justify-between border-b border-gray-700 pb-3">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <Clock size={18} className="text-amber-400" />
                      <span>Historial Reciente de Envíos (Últimos 10)</span>
                    </h3>
                  </div>

                  {(!formData.pushNotifications?.history || formData.pushNotifications.history.length === 0) ? (
                    <p className="text-sm text-gray-400 py-4 text-center">
                      Aún no has enviado notificaciones en vivo. Usa el formulario superior para enviar la primera.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {formData.pushNotifications.history.map((item) => (
                        <div key={item.id} className="bg-gray-900/70 border border-gray-700 rounded-xl p-4 flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                {item.badgeText || item.category || 'LIVE'}
                              </span>
                              <span className="text-[11px] text-gray-500">
                                {new Date(item.sentAt).toLocaleString()}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-white">{item.title}</h4>
                            <p className="text-xs text-gray-300 mt-1 line-clamp-2">{item.message}</p>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-800">
                            <button
                              type="button"
                              onClick={() => handleSendLivePush(item)}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1 transition-colors"
                            >
                              <RefreshCw size={12} />
                              <span>Reenviar En Vivo</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFormData(prev => ({
                                  ...prev,
                                  pushNotifications: {
                                    ...(prev.pushNotifications || { enabled: true, showOptInPrompt: true }),
                                    history: (prev.pushNotifications?.history || []).filter(h => h.id !== item.id)
                                  }
                                }));
                              }}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                              title="Eliminar del historial"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'podcast' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader title="Podcast y Transmisión" subtitle="Configura el video en vivo y la lista de episodios." />
                <div className="space-y-4 mb-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <InputGroup label="Título de la Sección">
                            <input type="text" value={formData.content.podcast.title || ''} onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, podcast: {...prev.content.podcast, title: e.target.value}}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                        <div className="flex items-end mb-4 pb-2">
                             <label className="flex items-center cursor-pointer bg-red-900/20 px-4 py-2.5 rounded-lg border border-red-900/50 hover:bg-red-900/30 transition-colors w-full">
                                <input type="checkbox" checked={!!formData.content.podcast.isLive} onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, podcast: {...prev.content.podcast, isLive: e.target.checked}}}))} className="h-5 w-5 accent-red-600 rounded bg-gray-800 border-gray-600" />
                                <span className="ml-3 font-bold text-red-400">Mostrar indicador "EN VIVO"</span>
                             </label>
                        </div>
                    </div>
                    <InputGroup label="Descripción">
                        <textarea rows={2} value={formData.content.podcast.description || ''} onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, podcast: {...prev.content.podcast, description: e.target.value}}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                    </InputGroup>
                    <div className="p-6 bg-gray-800 border border-gray-700 rounded-xl shadow-inner mb-6">
                        <h4 className="font-bold text-gray-200 text-sm mb-4 flex items-center border-b border-gray-700 pb-2"><Video size={18} className="mr-2 text-primary"/> Transmisión Principal</h4>
                        <MediaUploader label="URL del Video" value={formData.content.podcast.liveUrl || ''} onChange={(val) => setFormData(prev => ({...prev, content: {...prev.content, podcast: {...prev.content.podcast, liveUrl: val}}}))} type="video" />
                    </div>
                    <div className="flex justify-between items-center border-b border-gray-700 pb-4 pt-8 mb-4">
                        <h3 className="text-lg font-bold text-white">Episodios</h3>
                        <button onClick={addEpisode} className="bg-secondary text-primary px-4 py-2 rounded-lg font-bold hover:bg-yellow-500 flex items-center text-sm shadow-md"> <Plus size={18} className="mr-1"/> Agregar Episodio </button>
                    </div>
                    <div className="grid grid-cols-1 xl:grid-cols-2 lg:grid-cols-2 gap-6">
                        {formData.content.podcast.episodes.map((ep, idx) => (
                            <div key={ep.id} className="border border-gray-700 p-4 rounded-xl bg-gray-800 shadow-sm flex flex-col space-y-3 hover:bg-gray-750 transition-all relative">
                                <div className="flex justify-between items-center border-b border-gray-700 pb-2 mb-2">
                                    <span className="font-bold text-gray-500 text-xs uppercase tracking-wide">Episodio #{formData.content.podcast.episodes.length - idx}</span>
                                    <button onClick={() => removeEpisode(ep.id)} className="text-gray-500 hover:text-red-500 transition-colors"><Trash2 size={18} /></button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <InputGroup label="Título">
                                        <input type="text" value={ep.title || ''} onChange={e => updateEpisode(ep.id, 'title', e.target.value)} className="bg-gray-900 border border-gray-600 p-2 rounded-lg w-full text-sm text-white" />
                                    </InputGroup>
                                    <InputGroup label="Fecha">
                                        <input type="text" value={ep.date || ''} onChange={e => updateEpisode(ep.id, 'date', e.target.value)} className="bg-gray-900 border border-gray-600 p-2 rounded-lg w-full text-sm text-white" />
                                    </InputGroup>
                                </div>
                                <MediaUploader label="Video del Episodio" value={ep.videoUrl || ''} onChange={(val) => updateEpisode(ep.id, 'videoUrl', val)} type="video" />
                                <MediaUploader 
                                    label="Imagen Miniatura" 
                                    value={ep.image || ''} 
                                    onChange={(val) => updateEpisode(ep.id, 'image', val)} 
                                    type="image" 
                                />
                            </div>
                        ))}
                    </div>
                </div>
                <SaveAction />
              </div>
            )}

            {activeTab === 'program' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader 
                    title="Gestión de Programación" 
                    subtitle="Administra los programas que se muestran en la sección de programación." 
                    action={
                        <button 
                            onClick={adminProgramTab === 'week' ? addProgram : addWeekendProgram} 
                            className="bg-primary text-on-primary px-4 py-2 rounded-lg hover:bg-primary/90 flex items-center transition-colors font-bold shadow-lg shadow-primary/20"
                        >
                            <Plus size={20} className="mr-2" /> Agregar {adminProgramTab === 'week' ? 'Programa' : 'Fin de Semana'}
                        </button>
                    }
                />
                
                <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <InputGroup label="Título de la Sección">
                            <input type="text" value={formData.content.program.title || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, title: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                        <InputGroup label="Descripción General">
                            <input type="text" value={formData.content.program.description || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, description: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                        <InputGroup label="Estilo de Plantilla">
                            <select 
                                value={formData.content.program.layoutStyle || 'grid'} 
                                onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, layoutStyle: e.target.value as any}}}))} 
                                className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg"
                            >
                                <option value="grid">Cuadrícula Estándar</option>
                                <option value="list">Lista Vertical</option>
                                <option value="cards">Tarjetas Elegantes</option>
                                <option value="modern">Diseño Moderno</option>
                            </select>
                        </InputGroup>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pt-4 border-t border-gray-700/50">
                        <div className="flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                                <input 
                                    type="checkbox" 
                                    id="prog-autoplay"
                                    checked={formData.content.program.autoPlay !== false}
                                    onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, autoPlay: e.target.checked}}}))}
                                    className="w-5 h-5 accent-primary rounded bg-gray-900 border-gray-600"
                                />
                                <label htmlFor="prog-autoplay" className="text-sm font-bold text-gray-300 cursor-pointer">Auto-Reproducción</label>
                            </div>
                            <div className="flex items-center gap-3">
                                <input 
                                    type="checkbox" 
                                    id="prog-loop"
                                    checked={formData.content.program.infiniteLoop !== false}
                                    onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, infiniteLoop: e.target.checked}}}))}
                                    className="w-5 h-5 accent-primary rounded bg-gray-900 border-gray-600"
                                />
                                <label htmlFor="prog-loop" className="text-sm font-bold text-gray-300 cursor-pointer">Bucle Infinito (Sin retroceder)</label>
                            </div>
                            <div className="flex items-center gap-3">
                                <input 
                                    type="checkbox" 
                                    id="prog-pause-hover"
                                    checked={formData.content.program.pauseOnHover !== false}
                                    onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, pauseOnHover: e.target.checked}}}))}
                                    className="w-5 h-5 accent-primary rounded bg-gray-900 border-gray-600"
                                />
                                <label htmlFor="prog-pause-hover" className="text-sm font-bold text-gray-300 cursor-pointer">Pausar al pasar mouse</label>
                            </div>
                        </div>

                        <InputGroup label="Modo de Movimiento">
                            <select 
                                value={formData.content.program.scrollMode || 'continuous'} 
                                onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, scrollMode: e.target.value as any}}}))} 
                                className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg"
                            >
                                <option value="continuous">Flujo Continuo Infinito (Recomendado)</option>
                                <option value="step">Por Pasos con Intervalo</option>
                            </select>
                            <p className="text-[10px] text-gray-400 mt-1">El flujo continuo nunca retrocede ni rebota</p>
                        </InputGroup>

                        {formData.content.program.scrollMode !== 'step' ? (
                            <InputGroup label="Velocidad (px/s)">
                                <div className="flex items-center gap-2">
                                    <input 
                                        type="number" 
                                        min="15" 
                                        max="120" 
                                        step="5"
                                        value={formData.content.program.speed || 38} 
                                        onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, speed: parseInt(e.target.value) || 38}}}))} 
                                        className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" 
                                    />
                                </div>
                                <p className="text-[10px] text-gray-500 mt-1">Sugerido: 35-45 px/s para lectura óptima</p>
                            </InputGroup>
                        ) : (
                            <InputGroup label="Intervalo (ms)">
                                <div className="flex items-center gap-2">
                                    <input 
                                        type="number" 
                                        min="1000" 
                                        max="30000" 
                                        step="500"
                                        value={formData.content.program.interval || 4000} 
                                        onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, interval: parseInt(e.target.value) || 4000}}}))} 
                                        className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" 
                                    />
                                </div>
                                <p className="text-[10px] text-gray-500 mt-1">Tiempo entre desplazamientos</p>
                            </InputGroup>
                        )}

                        <InputGroup label="Dirección">
                            <select 
                                value={formData.content.program.direction || 'horizontal'} 
                                onChange={e => setFormData(prev => ({...prev, content: {...prev.content, program: {...prev.content.program, direction: e.target.value as any}}}))} 
                                className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg"
                            >
                                <option value="horizontal">Horizontal (Izquierda ← Derecha)</option>
                                <option value="vertical">Vertical (Abajo ↑ Arriba)</option>
                            </select>
                        </InputGroup>
                    </div>

                    {/* Admin Programming Tabs */}
                    <div className="flex border-b border-gray-700">
                        <button 
                            onClick={() => setAdminProgramTab('week')}
                            className={`px-6 py-3 font-bold text-sm transition-all border-b-2 ${adminProgramTab === 'week' ? 'border-primary text-primary bg-primary/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                        >
                            Lunes a Viernes
                        </button>
                        <button 
                            onClick={() => setAdminProgramTab('weekend')}
                            className={`px-6 py-3 font-bold text-sm transition-all border-b-2 ${adminProgramTab === 'weekend' ? 'border-primary text-primary bg-primary/5' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                        >
                            Fin de Semana
                        </button>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-6">
                        {(adminProgramTab === 'week' ? formData.content.program.programs : (formData.content.program.weekendPrograms || []))?.map((prog) => (
                            <div key={prog.id} className="bg-gray-900 p-6 rounded-xl border border-gray-700 relative group animate-fade-in flex flex-col">
                                <button 
                                    onClick={() => adminProgramTab === 'week' ? removeProgram(prog.id) : removeWeekendProgram(prog.id)} 
                                    className="absolute top-4 right-4 text-red-400 hover:text-red-300 p-2 hover:bg-red-900/30 rounded-lg transition-colors"
                                >
                                    <Trash2 size={18} />
                                </button>
                                
                                <div className="space-y-4">
                                    <InputGroup label="Título del Programa">
                                        <input 
                                            type="text" 
                                            value={prog.title || ''} 
                                            onChange={e => adminProgramTab === 'week' ? updateProgram(prog.id, 'title', e.target.value) : updateWeekendProgram(prog.id, 'title', e.target.value)} 
                                            className="w-full bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none" 
                                        />
                                    </InputGroup>
                                    <InputGroup label="Horario">
                                        <input 
                                            type="text" 
                                            value={prog.schedule || ''} 
                                            onChange={e => adminProgramTab === 'week' ? updateProgram(prog.id, 'schedule', e.target.value) : updateWeekendProgram(prog.id, 'schedule', e.target.value)} 
                                            className="w-full bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none" 
                                            placeholder={adminProgramTab === 'week' ? "Ej. Lunes a Viernes - 8:00 AM" : "Ej. Sábados y Domingos - 10:00 AM"} 
                                        />
                                    </InputGroup>
                                    <InputGroup label="Reseña / Descripción">
                                        <textarea 
                                            rows={3} 
                                            value={prog.description || ''} 
                                            onChange={e => adminProgramTab === 'week' ? updateProgram(prog.id, 'description', e.target.value) : updateWeekendProgram(prog.id, 'description', e.target.value)} 
                                            className="w-full bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none" 
                                        />
                                    </InputGroup>
                                    <InputGroup label="Nombre del Locutor / Conductor">
                                        <input 
                                            type="text" 
                                            value={prog.announcerName || ''} 
                                            onChange={e => adminProgramTab === 'week' ? updateProgram(prog.id, 'announcerName', e.target.value) : updateWeekendProgram(prog.id, 'announcerName', e.target.value)} 
                                            className="w-full bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none" 
                                            placeholder="Ej: Kenny García, Glendy García" 
                                        />
                                    </InputGroup>

                                    <MediaUploader 
                                        label="Foto del Locutor" 
                                        value={prog.announcerImage || ''} 
                                        onChange={(val) => adminProgramTab === 'week' ? updateProgram(prog.id, 'announcerImage', val) : updateWeekendProgram(prog.id, 'announcerImage', val)} 
                                        type="image" 
                                    />

                                    {/* REDES SOCIALES DEL LOCUTOR */}
                                    <div className="bg-gray-800/80 p-4 rounded-xl border border-gray-700/80 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className="w-6 h-6 rounded-lg bg-pink-500/20 text-pink-400 flex items-center justify-center">
                                                    <Instagram size={13} />
                                                </div>
                                                <span className="text-xs font-bold text-white">Redes del Locutor</span>
                                            </div>
                                            <span className="text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded-full font-bold">
                                                {Object.values(prog.socialLinks || {}).filter(Boolean).length} activas
                                            </span>
                                        </div>

                                        <p className="text-[11px] text-gray-400">
                                            Añade los enlaces para que los oyentes sigan al locutor directamente desde la plantilla:
                                        </p>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
                                            <div>
                                                <label className="text-[10px] font-bold text-pink-400 flex items-center gap-1 mb-1">
                                                    <Instagram size={11} /> Instagram
                                                </label>
                                                <input 
                                                    type="text" 
                                                    placeholder="@usuario o https://..." 
                                                    value={prog.socialLinks?.instagram || ''} 
                                                    onChange={e => updateProgramSocialLink(prog.id, 'instagram', e.target.value, adminProgramTab === 'weekend')} 
                                                    className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded text-xs focus:border-pink-500 outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold text-cyan-400 flex items-center gap-1 mb-1">
                                                    TikTok
                                                </label>
                                                <input 
                                                    type="text" 
                                                    placeholder="@usuario o https://..." 
                                                    value={prog.socialLinks?.tiktok || ''} 
                                                    onChange={e => updateProgramSocialLink(prog.id, 'tiktok', e.target.value, adminProgramTab === 'weekend')} 
                                                    className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded text-xs focus:border-cyan-500 outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold text-blue-400 flex items-center gap-1 mb-1">
                                                    <Facebook size={11} /> Facebook
                                                </label>
                                                <input 
                                                    type="text" 
                                                    placeholder="https://facebook.com/..." 
                                                    value={prog.socialLinks?.facebook || ''} 
                                                    onChange={e => updateProgramSocialLink(prog.id, 'facebook', e.target.value, adminProgramTab === 'weekend')} 
                                                    className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded text-xs focus:border-blue-500 outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold text-green-400 flex items-center gap-1 mb-1">
                                                    <MessageCircle size={11} /> WhatsApp
                                                </label>
                                                <input 
                                                    type="text" 
                                                    placeholder="Ej: +58 424 0000000" 
                                                    value={prog.socialLinks?.whatsapp || ''} 
                                                    onChange={e => updateProgramSocialLink(prog.id, 'whatsapp', e.target.value, adminProgramTab === 'weekend')} 
                                                    className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded text-xs focus:border-green-500 outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold text-sky-400 flex items-center gap-1 mb-1">
                                                    X (Twitter)
                                                </label>
                                                <input 
                                                    type="text" 
                                                    placeholder="@usuario o https://..." 
                                                    value={prog.socialLinks?.twitter || ''} 
                                                    onChange={e => updateProgramSocialLink(prog.id, 'twitter', e.target.value, adminProgramTab === 'weekend')} 
                                                    className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded text-xs focus:border-sky-500 outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-bold text-red-400 flex items-center gap-1 mb-1">
                                                    <Youtube size={11} /> YouTube
                                                </label>
                                                <input 
                                                    type="text" 
                                                    placeholder="https://youtube.com/..." 
                                                    value={prog.socialLinks?.youtube || ''} 
                                                    onChange={e => updateProgramSocialLink(prog.id, 'youtube', e.target.value, adminProgramTab === 'weekend')} 
                                                    className="w-full bg-gray-900 border border-gray-700 text-white px-2.5 py-1.5 rounded text-xs focus:border-red-500 outline-none" 
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* EPISODES MANAGEMENT */}
                                    <div className="mt-6 pt-6 border-t border-gray-700">
                                        <div className="flex justify-between items-center mb-4">
                                            <h4 className="text-md font-bold text-white">Episodios (Audios)</h4>
                                            <button 
                                                onClick={() => addProgramEpisode(prog.id, adminProgramTab === 'weekend')} 
                                                className="bg-indigo-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-indigo-700 flex items-center shadow-md transition-all"
                                            >
                                                <Plus size={14} className="mr-1"/> Agregar
                                            </button>
                                        </div>
                                        <div className="space-y-4">
                                            {(prog.episodes || []).map(ep => (
                                                <div key={ep.id} className="bg-gray-800 p-4 rounded-lg border border-gray-700 relative">
                                                    <button 
                                                        onClick={() => removeProgramEpisode(prog.id, ep.id, adminProgramTab === 'weekend')} 
                                                        className="absolute top-2 right-2 text-gray-500 hover:text-red-500 bg-gray-900 rounded p-1 shadow-sm border border-gray-700 z-10" 
                                                        title="Eliminar Episodio"
                                                    > 
                                                        <Trash2 size={14} /> 
                                                    </button>
                                                    <div className="grid grid-cols-1 gap-3 pr-8">
                                                        <InputGroup label="Título del Episodio">
                                                            <input 
                                                                type="text" 
                                                                value={ep.title || ''} 
                                                                onChange={e => updateProgramEpisode(prog.id, ep.id, 'title', e.target.value, adminProgramTab === 'weekend')} 
                                                                className="w-full bg-gray-900 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none text-sm" 
                                                            />
                                                        </InputGroup>
                                                        <InputGroup label="Fecha">
                                                            <input 
                                                                type="date" 
                                                                value={ep.date || ''} 
                                                                onChange={e => updateProgramEpisode(prog.id, ep.id, 'date', e.target.value, adminProgramTab === 'weekend')} 
                                                                className="w-full bg-gray-900 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none text-sm" 
                                                            />
                                                        </InputGroup>
                                                        <MediaUploader 
                                                            label="Foto del Invitado (Miniatura)" 
                                                            value={ep.guestImage || ''} 
                                                            onChange={(val) => updateProgramEpisode(prog.id, ep.id, 'guestImage', val, adminProgramTab === 'weekend')} 
                                                            type="image" 
                                                        />
                                                        <MediaUploader 
                                                            label="Audio (Podcast)" 
                                                            value={ep.audioUrl || ''} 
                                                            onChange={(val) => updateProgramEpisode(prog.id, ep.id, 'audioUrl', val, adminProgramTab === 'weekend')} 
                                                            type="audio" 
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    {/* END EPISODES MANAGEMENT */}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                <SaveAction />
              </div>
            )}

            {activeTab === 'clients' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader title="Galería de Clientes" subtitle="Gestiona los banners de tus clientes, sus redes sociales y productos." />
                
                <div className="flex justify-end">
                    <button 
                        onClick={addClient}
                        className="bg-primary text-white px-4 py-2 rounded-lg font-bold hover:bg-purple-900 flex items-center shadow-lg transition-all"
                    >
                        <Plus size={18} className="mr-2" /> Agregar Cliente
                    </button>
                </div>

                <div className="space-y-8">
                    {(formData.content.clients || []).map((client, index) => (
                        <div key={client.id} className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden shadow-xl">
                            <div className="bg-gray-700 px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-gray-600/50 transition-colors" onClick={(e) => toggleCollapse(client.id, e)}>
                                <div className="flex items-center gap-3">
                                    <div className="flex flex-col">
                                        <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, clients: moveArrayItem(prev.content.clients || [], index, 'up')}})); }} disabled={index === 0} className={`p-0.5 ${index === 0 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronUp size={16}/></button>
                                        <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, clients: moveArrayItem(prev.content.clients || [], index, 'down')}})); }} disabled={index === (formData.content.clients || []).length - 1} className={`p-0.5 ${index === (formData.content.clients || []).length - 1 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronDown size={16}/></button>
                                    </div>
                                    <h3 className="font-bold text-white flex items-center">
                                        <Users size={18} className="mr-2 text-secondary" /> {client.name || "Sin Nombre"}
                                    </h3>
                                </div>
                                <div className="flex items-center gap-4">
                                    <span className="text-gray-400">
                                        {collapsedItems[client.id] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                                    </span>
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); removeClient(client.id); }}
                                        className="text-red-400 hover:text-red-300 p-1.5 transition-colors bg-red-900/20 rounded-lg border border-red-900/50"
                                        title="Eliminar Cliente"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                            
                            {!collapsedItems[client.id] && (
                            <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-8">
                                <div className="space-y-4">
                                    <InputGroup label="Nombre del Cliente">
                                        <input 
                                            type="text" 
                                            value={client.name || ''} 
                                            onChange={e => updateClient(client.id, 'name', e.target.value)}
                                            className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" 
                                        />
                                    </InputGroup>
                                    
                                    <MediaUploader 
                                        label="Banner del Cliente (Imagen Principal)" 
                                        value={client.bannerUrl} 
                                        onChange={val => updateClient(client.id, 'bannerUrl', val)} 
                                    />

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <InputGroup label="WhatsApp (Número)">
                                            <input 
                                                type="text" 
                                                value={client.whatsapp || ''} 
                                                onChange={e => updateClient(client.id, 'whatsapp', e.target.value)}
                                                className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" 
                                                placeholder="Ej. +584140000000"
                                            />
                                        </InputGroup>
                                        <InputGroup label="Sitio Web">
                                            <input 
                                                type="text" 
                                                value={client.website || ''} 
                                                onChange={e => updateClient(client.id, 'website', e.target.value)}
                                                className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" 
                                                placeholder="https://..."
                                            />
                                        </InputGroup>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <InputGroup label="Instagram">
                                            <input 
                                                type="text" 
                                                value={client.instagram || ''} 
                                                onChange={e => updateClient(client.id, 'instagram', e.target.value)}
                                                className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg text-xs" 
                                            />
                                        </InputGroup>
                                        <InputGroup label="TikTok URL">
                                            <input 
                                                type="text" 
                                                value={client.tiktok || ''} 
                                                onChange={e => updateClient(client.id, 'tiktok', e.target.value)}
                                                className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg text-xs" 
                                            />
                                        </InputGroup>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <InputGroup label="Dirección Física">
                                        <textarea 
                                            value={client.address || ''} 
                                            onChange={e => updateClient(client.id, 'address', e.target.value)}
                                            className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg h-20" 
                                            placeholder="Calle, Ciudad, Referencia..."
                                        />
                                    </InputGroup>
                                    
                                    <InputGroup label="URL de Google Maps (Iframe src)">
                                        <input 
                                            type="text" 
                                            value={client.mapUrl || ''} 
                                            onChange={e => updateClient(client.id, 'mapUrl', e.target.value)}
                                            className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg text-xs" 
                                            placeholder="https://www.google.com/maps/embed?pb=..."
                                        />
                                        <p className="text-[10px] text-gray-500 mt-1 italic">Pega solo el atributo 'src' del código de inserción de Google Maps.</p>
                                    </InputGroup>

                                    <div>
                                        <label className="block text-sm font-bold text-gray-400 mb-2">Imágenes de Productos (Slider)</label>
                                        <div className="grid grid-cols-4 gap-2 mb-2">
                                            {client.productImages.map((img, idx) => (
                                                <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-gray-600 group">
                                                    <img src={img} className="w-full h-full object-cover" />
                                                    <button 
                                                        onClick={() => removeClientProductImage(client.id, idx)}
                                                        className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                                                    >
                                                        <Trash2 size={10} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                        <MediaUploader 
                                            label="Agregar Imagen de Producto" 
                                            value="" 
                                            onChange={val => addClientProductImage(client.id, val)} 
                                        />
                                    </div>
                                </div>
                            </div>
                            )}
                        </div>
                    ))}
                    
                    {(formData.content.clients || []).length === 0 && (
                        <div className="text-center py-20 bg-gray-800 rounded-xl border border-dashed border-gray-600">
                            <Users size={48} className="mx-auto text-gray-600 mb-4" />
                            <p className="text-gray-400">No hay clientes registrados aún.</p>
                        </div>
                    )}
                </div>
                
                <SaveAction />
              </div>
            )}

            {activeTab === 'gallery' && (
              <div className="space-y-6 animate-fade-in">
                 <SectionHeader title="Galería de Imágenes" subtitle="Organiza las fotos de eventos." />
                <div className="space-y-4 mb-8">
                     <div className="grid md:grid-cols-2 gap-4">
                        <InputGroup label="Título Galería">
                            <input type="text" value={formData.content.gallery.title} onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, gallery: {...prev.content.gallery, title: e.target.value}}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                        <InputGroup label="Descripción">
                             <input type="text" value={formData.content.gallery.description} onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, gallery: {...prev.content.gallery, description: e.target.value}}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                     </div>
                     
                     <div className="bg-gray-800 border border-gray-700 p-4 rounded-xl mt-6">
                        <InputGroup label="Modo de Galería">
                            <select 
                                value={formData.content.gallery.mode === 'live' ? 'manual' : (formData.content.gallery.mode || 'manual')} 
                                onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, gallery: {...prev.content.gallery, mode: e.target.value as 'manual' | 'widget'}}}))}
                                className="w-full bg-gray-900 border border-gray-600 text-white p-2 rounded-lg"
                            >
                                <option value="manual">Manual (Carrusel de Instagram/TikTok)</option>
                                <option value="widget">Automático (Código Widget / Embed)</option>
                            </select>
                            <p className="text-xs text-gray-400 mt-2">
                                Para un feed automático que se actualice solo, selecciona "Automático" y pega un código widget de plataformas como <a href="https://elfsight.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">Elfsight</a>, <a href="https://lightwidget.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">LightWidget</a> o <a href="https://curator.io" target="_blank" rel="noreferrer" className="text-primary hover:underline">Curator.io</a>.
                            </p>
                        </InputGroup>

                        {formData.content.gallery.mode === 'widget' && (
                            <div className="mt-4 animate-fade-in-up">
                                <InputGroup label="Código del Widget (HTML/Script)">
                                    <textarea 
                                        value={formData.content.gallery.widgetCode || ''} 
                                        onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, gallery: {...prev.content.gallery, widgetCode: e.target.value}}}))}
                                        className="w-full bg-gray-900 border border-gray-600 text-white p-3 rounded-lg font-mono text-sm h-32"
                                        placeholder={`<script src="...">\n<div class="..."></div>`}
                                    />
                                </InputGroup>
                            </div>
                        )}
                     </div>

                     {(!formData.content.gallery.mode || formData.content.gallery.mode === 'manual' || formData.content.gallery.mode === 'live') && (
                        <>
                            <div className="flex justify-between items-center border-b border-gray-700 pb-4 pt-6 mb-4">
                               <h3 className="text-lg font-bold text-white">Imágenes ({formData.content.gallery.images.length})</h3>
                               <button onClick={addGalleryItem} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-indigo-700 flex items-center text-sm shadow-md transition-transform active:scale-95"> <Plus size={18} className="mr-1"/> Agregar Imagen </button>
                           </div>
                           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                               {formData.content.gallery.images.map((img, index) => (
                            <div key={img.id} className="border border-gray-700 p-4 pt-10 rounded-xl bg-gray-800 shadow-sm hover:bg-gray-750 transition-all flex flex-col relative group">
                                <div className="absolute top-2 right-2 flex space-x-1 z-10">
                                    <button onClick={() => moveGalleryItem(index, 'up')} disabled={index === 0} className={`text-gray-400 bg-gray-900 rounded p-1.5 shadow-sm border border-gray-700 transition-colors ${index === 0 ? 'opacity-50 cursor-not-allowed' : 'hover:text-white hover:bg-gray-700'}`} title="Mover Izquierda"> <ChevronUp size={16} className="-rotate-90"/> </button>
                                    <button onClick={() => moveGalleryItem(index, 'down')} disabled={index === formData.content.gallery.images.length - 1} className={`text-gray-400 bg-gray-900 rounded p-1.5 shadow-sm border border-gray-700 transition-colors ${index === formData.content.gallery.images.length - 1 ? 'opacity-50 cursor-not-allowed' : 'hover:text-white hover:bg-gray-700'}`} title="Mover Derecha"> <ChevronDown size={16} className="-rotate-90"/> </button>
                                    <button onClick={() => removeGalleryItem(img.id)} className="text-gray-400 hover:text-red-500 bg-gray-900 rounded p-1.5 shadow-sm border border-gray-700" title="Eliminar"> <Trash2 size={16} /> </button>
                                </div>
                                <div className="mb-4">
                                    <InputGroup label="Tipo de Contenido">
                                        <select 
                                            value={img.type || 'image'} 
                                            onChange={e => updateGalleryItem(img.id, 'type', e.target.value)}
                                            className="w-full bg-gray-900 border border-gray-600 text-white p-2 rounded text-xs"
                                        >
                                            <option value="image">Imagen / Foto</option>
                                            <option value="instagram">Instagram Post</option>
                                            <option value="tiktok">TikTok Video</option>
                                            <option value="youtube">YouTube (Short/Video)</option>
                                        </select>
                                    </InputGroup>
                                    
                                    {(img.type === 'image' || !img.type) ? (
                                        <MediaUploader 
                                            label="Archivo de Imagen" 
                                            value={img.url} 
                                            onChange={(val) => updateGalleryItem(img.id, 'url', val)} 
                                            type="image" 
                                        />
                                    ) : (
                                        <InputGroup label="URL de la Publicación">
                                            <input 
                                                type="text" 
                                                value={img.url} 
                                                onChange={e => updateGalleryItem(img.id, 'url', e.target.value)} 
                                                className="w-full bg-gray-900 border border-gray-600 text-white p-2 rounded text-xs"
                                                placeholder={`https://www.${img.type}.com/...`}
                                            />
                                        </InputGroup>
                                    )}
                                </div>
                                <div className="space-y-3">
                                    <InputGroup label="Leyenda">
                                        <input type="text" value={img.caption || ''} onChange={e => updateGalleryItem(img.id, 'caption', e.target.value)} className="bg-gray-900 border border-gray-600 p-2 rounded w-full text-xs text-white placeholder-gray-500" />
                                    </InputGroup>
                                    <div className="flex items-center space-x-2 pt-1">
                                        <button onClick={() => updateGalleryItem(img.id, 'format', 'landscape')} className={`flex-1 py-1.5 rounded border flex items-center justify-center text-xs transition-colors ${img.format === 'landscape' ? 'bg-indigo-900/40 border-indigo-500 text-indigo-200 font-bold' : 'bg-gray-900 border-gray-600 text-gray-400 hover:bg-gray-700'}`}> <RectangleHorizontal size={14} className="mr-1.5"/> 16:9 </button>
                                        <button onClick={() => updateGalleryItem(img.id, 'format', 'portrait')} className={`flex-1 py-1.5 rounded border flex items-center justify-center text-xs transition-colors ${img.format === 'portrait' ? 'bg-indigo-900/40 border-indigo-500 text-indigo-200 font-bold' : 'bg-gray-900 border-gray-600 text-gray-400 hover:bg-gray-700'}`}> <RectangleVertical size={14} className="mr-1.5"/> 9:16 </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                            </div>
                        </>
                     )}
                </div>
                <SaveAction />
              </div>
            )}
            
            {activeTab === 'leads' && <LeadsView />}
            
            {activeTab === 'help' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader title="Ayuda: Firebase y Persistencia" subtitle="Información importante sobre cómo se guardan tus datos." />
                
                <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 space-y-4">
                    <div className="flex items-start space-x-4">
                        <div className="bg-yellow-500/20 p-3 rounded-lg text-yellow-500">
                            <AlertTriangle size={24} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white mb-2">¿Por qué no se guardan mis imágenes en Firebase?</h3>
                            <p className="text-sm text-gray-400 leading-relaxed">
                                Actualmente, esta aplicación guarda la configuración en el <strong>almacenamiento local (LocalStorage)</strong> de tu navegador. 
                                Esto significa que los cambios que hagas solo se verán en el navegador donde los realizaste.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                        <div className="bg-gray-900 p-5 rounded-xl border border-gray-700">
                            <h4 className="font-bold text-primary mb-3 flex items-center">
                                <ImageIcon size={18} className="mr-2" /> Límite de Espacio (5MB)
                            </h4>
                            <p className="text-xs text-gray-400 leading-relaxed">
                                El navegador tiene un límite de 5MB para guardar datos. Las imágenes que subes se convierten a texto (Base64), lo cual ocupa mucho espacio. 
                                <br/><br/>
                                <strong>Solución:</strong> Usa imágenes comprimidas o enlaces externos (URLs) para evitar saturar el almacenamiento.
                            </p>
                        </div>
                        <div className="bg-gray-900 p-5 rounded-xl border border-gray-700">
                            <h4 className="font-bold text-secondary mb-3 flex items-center">
                                <Globe size={18} className="mr-2" /> Despliegue en Firebase
                            </h4>
                            <p className="text-xs text-gray-400 leading-relaxed">
                                Firebase Hosting es estático. Para que los cambios sean globales (que todos los vean), necesitarías integrar <strong>Firebase Firestore</strong>.
                                <br/><br/>
                                <strong>Recomendación:</strong> Usa la función de <strong>"Exportar Backup"</strong> en la pestaña Base de Datos para guardar tus cambios en un archivo y poder restaurarlos si cambias de navegador.
                            </p>
                        </div>
                    </div>

                    <div className="mt-6 p-4 bg-primary/10 border border-primary/20 rounded-lg">
                        <p className="text-sm text-primary font-bold mb-2">Pasos para que tus cambios sean permanentes en Firebase:</p>
                        <ol className="text-xs text-gray-300 list-decimal list-inside space-y-2">
                            <li>Realiza todos tus cambios en el panel de administración localmente.</li>
                            <li>Ve a la pestaña <strong>Base de Datos</strong> y haz clic en <strong>Descargar Backup (JSON)</strong>.</li>
                            <li>Si deseas que el sitio web tenga estos datos por defecto al cargar, debes reemplazar el contenido del archivo <code className="bg-black px-1 rounded">constants.ts</code> con los datos de tu backup (requiere conocimientos técnicos).</li>
                        </ol>
                    </div>
                </div>
              </div>
            )}

            {activeTab === 'news' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader 
                    title="Gestión de Noticias" 
                    subtitle="Administra los artículos redactados y las fuentes RSS en vivo para tu audiencia." 
                    action={
                        <div className="flex items-center gap-2">
                            {newsSubTab === 'articles' && (
                                <>
                                    <button 
                                        onClick={loadDefaultNewsArticles} 
                                        className="bg-gray-700 hover:bg-gray-600 text-gray-200 px-3 py-2 rounded-lg font-bold flex items-center text-xs shadow-md transition-all"
                                        title="Cargar artículos de demostración predefinidos"
                                    >
                                        <Sparkles size={15} className="mr-1 text-secondary"/> Cargar Ejemplos
                                    </button>
                                    <button onClick={addNewsArticle} className="bg-primary text-white px-4 py-2 rounded-lg font-bold hover:bg-purple-900 flex items-center text-sm shadow-md transition-all active:scale-95">
                                        <Plus size={18} className="mr-1"/> Agregar Noticia
                                    </button>
                                </>
                            )}
                            {newsSubTab === 'rss' && (
                                <button onClick={addRssFeed} className="bg-secondary text-white px-4 py-2 rounded-lg font-bold hover:bg-orange-600 flex items-center text-sm shadow-md transition-all active:scale-95">
                                    <Plus size={18} className="mr-1"/> Agregar Fuente RSS
                                </button>
                            )}
                        </div>
                    }
                />

                {/* Subtabs Selector */}
                <div className="flex items-center gap-2 border-b border-gray-700 pb-3">
                    <button
                        onClick={() => setNewsSubTab('articles')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                            newsSubTab === 'articles'
                                ? 'bg-primary text-white shadow-lg'
                                : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
                        }`}
                    >
                        <FileText size={16} />
                        Artículos Redactados
                        <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-black/30">
                            {(formData.content.news?.articles || []).length}
                        </span>
                    </button>
                    <button
                        onClick={() => setNewsSubTab('rss')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                            newsSubTab === 'rss'
                                ? 'bg-secondary text-white shadow-lg'
                                : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
                        }`}
                    >
                        <Rss size={16} />
                        Noticias RSS en Vivo
                        <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-black/30">
                            {(formData.content.news?.rssFeeds || []).length}
                        </span>
                    </button>
                </div>
                
                <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <InputGroup label="Título de la Sección">
                            <input type="text" value={formData.content.news?.title || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, news: {...prev.content.news!, title: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg focus:border-primary outline-none" />
                        </InputGroup>
                        <InputGroup label="Descripción">
                            <input type="text" value={formData.content.news?.description || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, news: {...prev.content.news!, description: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg focus:border-primary outline-none" />
                        </InputGroup>
                    </div>
                </div>

                {newsSubTab === 'articles' && (
                    <div className="space-y-6 animate-fade-in">
                        <div className="flex justify-between items-center">
                            <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                <FileText size={20} className="text-primary"/> Lista de Artículos ({(formData.content.news?.articles || []).length})
                            </h3>
                            {(formData.content.news?.articles || []).length > 0 && (
                                <button onClick={addNewsArticle} className="text-primary text-sm font-bold hover:underline flex items-center">
                                    <Plus size={16} className="mr-1"/> Añadir otra noticia
                                </button>
                            )}
                        </div>

                        <div className="space-y-4">
                            {(formData.content.news?.articles || []).map((article, idx) => (
                                <div key={article.id} className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden shadow-lg animate-fade-in relative group">
                                    <div className="bg-gray-700/80 px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-gray-600/60 transition-colors" onClick={(e) => toggleCollapse(article.id, e)}>
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="flex flex-col">
                                                <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, news: {...prev.content.news!, articles: moveArrayItem(prev.content.news?.articles || [], idx, 'up')}}})); }} disabled={idx === 0} className={`p-0.5 ${idx === 0 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronUp size={16}/></button>
                                                <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, news: {...prev.content.news!, articles: moveArrayItem(prev.content.news?.articles || [], idx, 'down')}}})); }} disabled={idx === (formData.content.news?.articles || []).length - 1} className={`p-0.5 ${idx === (formData.content.news?.articles || []).length - 1 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronDown size={16}/></button>
                                            </div>
                                            {article.image && (
                                                <img src={article.image} alt={article.title} className="w-10 h-10 rounded-lg object-cover bg-gray-900 border border-gray-600 flex-shrink-0" onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
                                            )}
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 mb-0.5">
                                                    <span className="bg-primary/80 text-white text-[10px] font-bold px-2 py-0.5 rounded">Noticia #{formData.content.news!.articles.length - idx}</span>
                                                    {article.category && (
                                                        <span className="bg-gray-800 text-gray-300 text-[10px] px-2 py-0.5 rounded border border-gray-600 font-medium">{article.category}</span>
                                                    )}
                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${article.isPublished ? 'bg-green-900/60 text-green-300 border border-green-700/50' : 'bg-yellow-900/60 text-yellow-300 border border-yellow-700/50'}`}>
                                                        {article.isPublished ? 'Publicado' : 'Borrador'}
                                                    </span>
                                                </div>
                                                <h3 className="font-bold text-white text-sm truncate max-w-[200px] sm:max-w-md md:max-w-xl">
                                                    {(article.title && article.title.length > 0) ? article.title : "Sin título"}
                                                </h3>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-3 flex-shrink-0">
                                            <label className="relative inline-flex items-center cursor-pointer" title={article.isPublished ? 'Publicado' : 'Borrador'} onClick={(e) => e.stopPropagation()}>
                                                <input 
                                                    type="checkbox" 
                                                    checked={!!article.isPublished} 
                                                    onChange={(e) => updateNewsArticle(article.id, 'isPublished', e.target.checked)}
                                                    className="sr-only peer"
                                                />
                                                <div className="w-9 h-5 bg-gray-600 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-green-500"></div>
                                            </label>
                                            <span className="text-gray-400">
                                                {collapsedItems[article.id] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                                            </span>
                                            <button 
                                                onClick={(e) => { e.stopPropagation(); removeNewsArticle(article.id); }}
                                                className="text-red-400 hover:text-red-300 p-1.5 transition-colors bg-red-900/20 rounded-lg border border-red-900/50"
                                                title="Eliminar Noticia"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>

                                    {!collapsedItems[article.id] && (
                                    <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-gray-700/50">
                                        <div className="space-y-4">
                                            <InputGroup label="Título de la Noticia">
                                                <input 
                                                    type="text" 
                                                    value={article.title || ''} 
                                                    onChange={e => updateNewsArticle(article.id, 'title', e.target.value)}
                                                    className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg focus:border-primary outline-none font-bold" 
                                                    placeholder="Ej: Gran Concierto de Aniversario"
                                                />
                                            </InputGroup>

                                            <div className="grid grid-cols-2 gap-4">
                                                <InputGroup label="Categoría">
                                                    <input 
                                                        type="text" 
                                                        value={article.category || ''} 
                                                        onChange={e => updateNewsArticle(article.id, 'category', e.target.value)}
                                                        className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg focus:border-primary outline-none" 
                                                        placeholder="Ej. Música, Farándula..."
                                                    />
                                                </InputGroup>
                                                <InputGroup label="Fecha">
                                                    <input 
                                                        type="text" 
                                                        value={article.date || ''} 
                                                        onChange={e => updateNewsArticle(article.id, 'date', e.target.value)}
                                                        className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg focus:border-primary outline-none" 
                                                    />
                                                </InputGroup>
                                            </div>

                                            <InputGroup label="Autor o Redacción">
                                                <input 
                                                    type="text" 
                                                    value={article.author || ''} 
                                                    onChange={e => updateNewsArticle(article.id, 'author', e.target.value)}
                                                    className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg focus:border-primary outline-none" 
                                                    placeholder="Ej: Redacción BUENÍSIMA"
                                                />
                                            </InputGroup>

                                            <MediaUploader 
                                                label="Imagen de la Noticia" 
                                                value={article.image || ''} 
                                                onChange={val => updateNewsArticle(article.id, 'image', val)} 
                                            />
                                        </div>

                                        <div className="space-y-4">
                                            <InputGroup label="Resumen (Breve)">
                                                <textarea 
                                                    value={article.summary || ''} 
                                                    onChange={e => updateNewsArticle(article.id, 'summary', e.target.value)}
                                                    className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg h-24 resize-none" 
                                                    placeholder="Un breve resumen que aparece en la tarjeta pública..."
                                                />
                                            </InputGroup>

                                            <InputGroup label="Contenido Completo">
                                                <textarea 
                                                    value={article.content || ''} 
                                                    onChange={e => updateNewsArticle(article.id, 'content', e.target.value)}
                                                    className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg h-56 font-sans text-sm" 
                                                    placeholder="Escribe todo el texto de la noticia aquí..."
                                                />
                                            </InputGroup>
                                        </div>
                                    </div>
                                    )}
                                </div>
                            ))}

                            {(formData.content.news?.articles || []).length === 0 && (
                                <div className="text-center py-16 bg-gray-800/60 rounded-2xl border border-dashed border-gray-700 p-8 space-y-4">
                                    <Newspaper size={48} className="mx-auto text-primary opacity-60" />
                                    <h4 className="text-lg font-bold text-white">No hay noticias redactadas</h4>
                                    <p className="text-gray-400 max-w-md mx-auto text-sm">Crea tu primera noticia o carga los artículos de ejemplo con un solo clic.</p>
                                    <div className="flex justify-center gap-3 pt-2">
                                        <button onClick={loadDefaultNewsArticles} className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center">
                                            <Sparkles size={16} className="mr-1.5 text-secondary" /> Cargar Ejemplos
                                        </button>
                                        <button onClick={addNewsArticle} className="bg-primary hover:bg-purple-900 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center">
                                            <Plus size={16} className="mr-1.5" /> Crear Noticia
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {newsSubTab === 'rss' && (
                    <div className="space-y-6 animate-fade-in">
                        <div className="flex justify-between items-center">
                            <div>
                                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                    <Rss size={20} className="text-secondary"/> Fuentes RSS Configuradas
                                </h3>
                                <p className="text-sm text-gray-400">Las noticias de estos canales XML se obtienen en tiempo real en la web pública.</p>
                            </div>
                            <div className="flex gap-2">
                                <button 
                                    onClick={fetchAdminRss} 
                                    disabled={loadingAdminRss || (formData.content.news?.rssFeeds || []).length === 0}
                                    className="bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-xs font-bold flex items-center disabled:opacity-50"
                                >
                                    <RefreshCw size={14} className={`mr-1.5 ${loadingAdminRss ? 'animate-spin' : ''}`}/> Probar y Cargar RSS
                                </button>
                                <button onClick={addRssFeed} className="bg-secondary text-white px-4 py-2 rounded-lg font-bold hover:bg-orange-600 flex items-center text-sm shadow-md transition-all active:scale-95">
                                    <Plus size={18} className="mr-1"/> Agregar RSS
                                </button>
                            </div>
                        </div>
                        
                        <div className="space-y-4">
                            {(formData.content.news?.rssFeeds || []).map((feed) => (
                                <div key={feed.id} className="bg-gray-800 p-5 rounded-xl border border-gray-700 relative flex flex-col md:flex-row items-start md:items-center gap-4">
                                    <div className="w-full md:w-1/3">
                                        <InputGroup label="Nombre del Diario / Portal">
                                            <input 
                                                type="text" 
                                                value={feed.name || ''} 
                                                onChange={e => updateRssFeed(feed.id, 'name', e.target.value)}
                                                className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg focus:border-secondary outline-none font-bold text-sm" 
                                                placeholder="Ej. Billboard Español"
                                            />
                                        </InputGroup>
                                    </div>
                                    <div className="w-full md:w-2/3">
                                        <InputGroup label="Enlace del feed RSS (.xml)">
                                            <input 
                                                type="text" 
                                                value={feed.url || ''} 
                                                onChange={e => updateRssFeed(feed.id, 'url', e.target.value)}
                                                className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg focus:border-secondary outline-none font-mono text-xs" 
                                                placeholder="https://billboard.com/feed/"
                                            />
                                        </InputGroup>
                                    </div>
                                    <button 
                                        onClick={() => removeRssFeed(feed.id)} 
                                        className="text-gray-500 hover:text-red-400 transition-colors p-2.5 bg-gray-900 hover:bg-red-900/20 rounded-xl border border-gray-700 self-end md:self-center"
                                        title="Eliminar RSS"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            ))}
                            
                            {(formData.content.news?.rssFeeds || []).length === 0 && (
                                <div className="text-center py-12 bg-gray-800/50 rounded-xl border border-dashed border-gray-700">
                                    <Rss size={36} className="mx-auto text-secondary opacity-50 mb-2" />
                                    <p className="text-gray-400 text-sm">No hay fuentes RSS configuradas.</p>
                                    <button onClick={addRssFeed} className="mt-3 text-secondary hover:underline font-bold text-sm">Agregar Fuente RSS</button>
                                </div>
                            )}
                        </div>

                        {/* Live RSS Feed Preview Panel */}
                        <div className="mt-8 pt-6 border-t border-gray-700">
                            <div className="flex justify-between items-center mb-4">
                                <h4 className="text-sm font-bold text-gray-300 uppercase tracking-wider flex items-center gap-2">
                                    <Eye size={16} className="text-secondary" /> Vista Previa de Noticias en Vivo (RSS)
                                </h4>
                                {adminRssArticles.length > 0 && (
                                    <span className="text-xs text-green-400 bg-green-950/60 border border-green-800/60 px-2.5 py-0.5 rounded-full font-bold">
                                        {adminRssArticles.length} noticias activas
                                    </span>
                                )}
                            </div>

                            {loadingAdminRss ? (
                                <div className="flex justify-center items-center py-10 bg-gray-900/50 rounded-xl border border-gray-800">
                                    <Loader2 size={24} className="animate-spin text-secondary mr-2" />
                                    <span className="text-gray-400 text-sm">Cargando feeds RSS...</span>
                                </div>
                            ) : adminRssArticles.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {adminRssArticles.slice(0, 6).map((art, i) => (
                                        <div key={art.id || i} className="bg-gray-900 p-4 rounded-xl border border-gray-800 flex flex-col justify-between hover:border-gray-700 transition-colors">
                                            {art.image && (
                                                <img src={art.image} alt={art.title} className="w-full h-32 object-cover rounded-lg mb-3 bg-black" onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }} />
                                            )}
                                            <div>
                                                <div className="flex items-center justify-between text-[11px] text-gray-500 mb-1">
                                                    <span className="text-secondary font-bold">{art.author || 'RSS Feed'}</span>
                                                    <span>{art.date}</span>
                                                </div>
                                                <h5 className="font-bold text-white text-xs line-clamp-2 mb-2">{art.title}</h5>
                                                <p className="text-gray-400 text-[11px] line-clamp-2">{art.summary}</p>
                                            </div>
                                            {art.link && (
                                                <a href={art.link} target="_blank" rel="noopener noreferrer" className="text-xs text-secondary hover:underline flex items-center mt-3 pt-2 border-t border-gray-800">
                                                    <ExternalLink size={12} className="mr-1" /> Leer en fuente original
                                                </a>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-8 bg-gray-900/40 rounded-xl border border-gray-800 text-gray-500 text-xs">
                                    Haz clic en "Probar y Cargar RSS" para visualizar las noticias obtenidas en vivo.
                                </div>
                            )}
                        </div>
                    </div>
                )}

                <SaveAction />
              </div>
            )}

            {activeTab === 'topvideos' && (
              <div className="space-y-6 animate-fade-in">
                  <SectionHeader 
                      title="Más viral y comentado" 
                      subtitle="Administra los videos más virales de YouTube con miniaturas y reproducción en vivo." 
                      action={
                          <div className="flex items-center gap-2">
                              <button 
                                  onClick={loadDefaultTopVideos} 
                                  className="bg-gray-700 hover:bg-gray-600 text-gray-200 px-3 py-2 rounded-lg font-bold flex items-center text-xs shadow-md transition-all"
                                  title="Cargar videos musicales virales recomendados"
                              >
                                  <Sparkles size={15} className="mr-1 text-secondary"/> Cargar Videos Virales
                              </button>
                              <button onClick={addTopVideo} className="bg-primary text-white px-4 py-2 rounded-lg font-bold hover:bg-purple-900 flex items-center text-sm shadow-md transition-all active:scale-95">
                                  <Plus size={18} className="mr-1"/> Añadir Video ({(formData.content.topVideos?.videos || []).length})
                              </button>
                          </div>
                      }
                  />
                  
                  <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 space-y-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-lg font-bold text-white">Habilitar Sección en el Sitio</h3>
                            <p className="text-sm text-gray-400">Mostrar o esconder la sección de videos más virales en la portada principal.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.content.topVideos?.enabled ?? true} 
                                onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, topVideos: {...prev.content.topVideos!, enabled: e.target.checked}}}))}
                                className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                        </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-700">
                        <InputGroup label="Título de la Sección">
                            <input type="text" value={formData.content.topVideos?.title || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, topVideos: {...prev.content.topVideos!, title: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg focus:border-primary outline-none" />
                        </InputGroup>
                        <InputGroup label="Descripción">
                            <input type="text" value={formData.content.topVideos?.description || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, topVideos: {...prev.content.topVideos!, description: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg focus:border-primary outline-none" />
                        </InputGroup>
                    </div>
                  </div>

                  <div className="mt-8">
                      <div className="flex justify-between items-center mb-4">
                          <div>
                              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                  <Youtube size={24} className="text-red-500" /> Videos Activos en Portada
                              </h3>
                              <p className="text-xs text-gray-400">Puedes ingresar enlaces directos de YouTube (ej. <code>https://www.youtube.com/watch?v=...</code>, enlaces cortos <code>youtu.be/...</code> o Shorts).</p>
                          </div>
                      </div>

                      <div className="space-y-4">
                          {(formData.content.topVideos?.videos || []).map((video, idx) => {
                              const yt = getYouTubeIdAndThumb(video.url);
                              return (
                                  <div key={video.id} className="bg-gray-800 rounded-xl border border-gray-700 flex flex-col justify-between overflow-hidden shadow-lg animate-fade-in">
                                      <div className="bg-gray-700/80 px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-gray-600/60 transition-colors" onClick={(e) => toggleCollapse(video.id, e)}>
                                          <div className="flex items-center gap-3 min-w-0">
                                              <div className="flex flex-col">
                                                  <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, topVideos: {...prev.content.topVideos!, videos: moveArrayItem(prev.content.topVideos?.videos || [], idx, 'up')}}})); }} disabled={idx === 0} className={`p-0.5 ${idx === 0 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronUp size={16}/></button>
                                                  <button onClick={(e) => { e.stopPropagation(); setFormData(prev => ({...prev, content: {...prev.content, topVideos: {...prev.content.topVideos!, videos: moveArrayItem(prev.content.topVideos?.videos || [], idx, 'down')}}})); }} disabled={idx === (formData.content.topVideos?.videos || []).length - 1} className={`p-0.5 ${idx === (formData.content.topVideos?.videos || []).length - 1 ? 'text-gray-600 pointer-events-none' : 'text-gray-400 hover:text-white'}`}><ChevronDown size={16}/></button>
                                              </div>
                                              <div className="w-8 h-8 flex-shrink-0 bg-primary text-white rounded-lg flex items-center justify-center font-black text-sm shadow">
                                                  #{idx + 1}
                                              </div>
                                              {yt.thumb ? (
                                                  <div className="relative w-14 h-9 rounded bg-black overflow-hidden flex-shrink-0 border border-gray-600 group/thumb">
                                                      <img src={yt.thumb} alt={video.title} className="w-full h-full object-cover" />
                                                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                                                          <Play size={12} className="text-white fill-white" />
                                                      </div>
                                                  </div>
                                              ) : (
                                                  <div className="w-14 h-9 rounded bg-gray-900 flex-shrink-0 border border-gray-700 flex items-center justify-center text-gray-500">
                                                      <Youtube size={16} />
                                                  </div>
                                              )}
                                              <div className="min-w-0">
                                                  <h3 className="font-bold text-white text-sm truncate max-w-[200px] sm:max-w-sm md:max-w-md">
                                                      {video.title || "Video sin título"}
                                                  </h3>
                                                  <p className="text-[11px] text-gray-400 truncate max-w-[200px] sm:max-w-xs font-mono">
                                                      {video.url || "Sin URL asignada"}
                                                  </p>
                                              </div>
                                          </div>
                                          <div className="flex items-center gap-3 flex-shrink-0">
                                              {yt.embedUrl && (
                                                  <button
                                                      type="button"
                                                      onClick={(e) => { e.stopPropagation(); setPreviewVideo({ url: video.url, title: video.title }); }}
                                                      className="bg-red-600/20 hover:bg-red-600/40 text-red-300 border border-red-500/40 text-xs px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-all"
                                                      title="Probar reproducción"
                                                  >
                                                      <Play size={12} className="fill-current" /> Probar
                                                  </button>
                                              )}
                                              <span className="text-gray-400">
                                                  {collapsedItems[video.id] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                                              </span>
                                              <button onClick={(e) => { e.stopPropagation(); removeTopVideo(video.id); }} className="text-red-400 hover:text-red-300 p-1.5 transition-colors bg-red-900/20 rounded-lg border border-red-900/50" title="Eliminar Video">
                                                  <Trash2 size={16} />
                                              </button>
                                          </div>
                                      </div>

                                      {!collapsedItems[video.id] && (
                                      <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 w-full border-t border-gray-700/50 bg-gray-800/50">
                                          <div className="space-y-4">
                                              <InputGroup label="Artista / Título del Tema">
                                                  <input 
                                                      type="text" 
                                                      value={video.title || ''} 
                                                      onChange={e => updateTopVideo(video.id, 'title', e.target.value)}
                                                      className="w-full bg-gray-900 border border-gray-700 text-white p-2.5 rounded-lg focus:border-primary outline-none font-bold" 
                                                      placeholder="Ej: Karol G - Si Antes Te Hubiera Conocido"
                                                  />
                                              </InputGroup>

                                              <InputGroup label="URL de YouTube">
                                                  <div className="flex relative">
                                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                                        <Youtube size={18} className={yt.id ? "text-red-500" : "text-gray-500"} />
                                                    </div>
                                                    <input 
                                                        type="text" 
                                                        value={video.url || ''} 
                                                        onChange={e => updateTopVideo(video.id, 'url', e.target.value)}
                                                        className={`w-full pl-10 pr-10 bg-gray-900 border ${yt.id ? 'border-green-500/70' : 'border-gray-700'} text-white p-2.5 rounded-lg focus:border-primary outline-none font-mono text-sm`} 
                                                        placeholder="https://www.youtube.com/watch?v=..."
                                                    />
                                                    {yt.id && (
                                                        <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-green-400">
                                                            <CheckCircle2 size={16} />
                                                        </div>
                                                    )}
                                                  </div>
                                              </InputGroup>
                                          </div>

                                          <div className="flex flex-col justify-between p-4 bg-gray-900 rounded-xl border border-gray-700">
                                              <div className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                                                  <span>Miniatura Detectada</span>
                                                  {yt.id && <span className="text-green-400 font-mono text-[10px]">ID: {yt.id}</span>}
                                              </div>
                                              {yt.thumb ? (
                                                  <div className="relative aspect-video rounded-lg overflow-hidden border border-gray-700 group">
                                                      <img src={yt.thumb} alt={video.title} className="w-full h-full object-cover" />
                                                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                          <button
                                                              type="button"
                                                              onClick={() => setPreviewVideo({ url: video.url, title: video.title })}
                                                              className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-lg"
                                                          >
                                                              <Play size={14} className="fill-white" /> Probar Video
                                                          </button>
                                                      </div>
                                                  </div>
                                              ) : (
                                                  <div className="aspect-video bg-gray-950 rounded-lg flex flex-col items-center justify-center text-gray-500 text-xs border border-dashed border-gray-800">
                                                      <Youtube size={28} className="opacity-40 mb-1" />
                                                      <span>Pega un enlace válido de YouTube</span>
                                                  </div>
                                              )}
                                              {video.url && (
                                                  <div className="flex items-center justify-between pt-3 mt-2 border-t border-gray-800 text-xs">
                                                      <a href={video.url} target="_blank" rel="noopener noreferrer" className="text-red-400 hover:underline flex items-center gap-1">
                                                          <ExternalLink size={12} /> Ver en YouTube
                                                      </a>
                                                      <button
                                                          type="button"
                                                          onClick={() => setPreviewVideo({ url: video.url, title: video.title })}
                                                          className="text-gray-300 hover:text-white font-bold"
                                                      >
                                                          Reproducir aquí
                                                      </button>
                                                  </div>
                                              )}
                                          </div>
                                      </div>
                                      )}
                                  </div>
                              );
                          })}
                          
                          {(formData.content.topVideos?.videos || []).length === 0 && (
                              <div className="text-center py-16 bg-gray-800/60 rounded-2xl border border-dashed border-gray-700 p-8 space-y-4">
                                  <Youtube size={48} className="mx-auto text-red-500 opacity-60" />
                                  <h4 className="text-lg font-bold text-white">No hay videos virales agregados</h4>
                                  <p className="text-gray-400 max-w-md mx-auto text-sm">Añade los videos virales de YouTube o carga una lista recomendada con un clic.</p>
                                  <div className="flex justify-center gap-3 pt-2">
                                      <button onClick={loadDefaultTopVideos} className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center">
                                          <Sparkles size={16} className="mr-1.5 text-secondary" /> Cargar Videos Virales
                                      </button>
                                      <button onClick={addTopVideo} className="bg-primary hover:bg-purple-900 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center">
                                          <Plus size={16} className="mr-1.5" /> Añadir Video
                                      </button>
                                  </div>
                              </div>
                          )}
                      </div>
                  </div>

                  {/* History of Weekly Top Videos */}
                  <div className="mt-12 border-t border-gray-700 pt-8">
                      <div className="flex justify-between items-center mb-6">
                          <div>
                              <h3 className="text-xl font-bold text-white">Historial Semanal</h3>
                              <p className="text-sm text-gray-400">Guarda las listas anteriores de videos más virales y comentados.</p>
                          </div>
                          <button onClick={addWeeklyList} className="bg-secondary text-white px-4 py-2 rounded-lg font-bold hover:bg-orange-600 flex items-center text-sm shadow-md transition-all active:scale-95">
                              <Plus size={18} className="mr-1"/> Añadir Semana Histórica
                          </button>
                      </div>

                      <div className="space-y-6">
                          {(formData.content.topVideos?.history || []).map((weekList) => (
                              <div key={weekList.id} className="bg-gray-800 p-6 rounded-xl border border-gray-700 relative">
                                  <button onClick={() => removeWeeklyList(weekList.id)} className="absolute top-4 right-4 text-red-400 hover:text-red-300 p-2 hover:bg-red-900/30 rounded-lg transition-colors">
                                      <Trash2 size={18} />
                                  </button>
                                  
                                  <InputGroup label="Semana (e.g. Semana del 10 al 16 de Mayo)">
                                      <input 
                                          type="text" 
                                          value={weekList.date || ''} 
                                          onChange={e => updateWeeklyList(weekList.id, 'date', e.target.value)}
                                          className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg mb-4" 
                                      />
                                  </InputGroup>

                                  <div className="flex justify-between items-center mb-4 border-b border-gray-700 pb-2">
                                      <h4 className="text-sm font-bold text-gray-300">Videos de la semana</h4>
                                      {(weekList.videos || []).length < 5 && (
                                          <button onClick={() => addVideoToWeeklyList(weekList.id)} className="text-xs text-primary font-bold hover:underline">
                                              + Añadir Video {((weekList.videos || []).length)}/5
                                          </button>
                                      )}
                                  </div>

                                  <div className="space-y-3">
                                      {(weekList.videos || []).map((video, idx) => (
                                          <div key={video.id} className="flex flex-col md:flex-row items-center gap-3 bg-gray-900 p-3 rounded-lg border border-gray-700">
                                              <span className="font-bold text-gray-500 w-6 text-center">{idx + 1}</span>
                                              <input 
                                                  type="text" 
                                                  value={video.title || ''} 
                                                  onChange={e => updateVideoInWeeklyList(weekList.id, video.id, 'title', e.target.value)}
                                                  className="flex-1 bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none text-sm" 
                                                  placeholder="Artista - Título"
                                              />
                                              <input 
                                                  type="text" 
                                                  value={video.url || ''} 
                                                  onChange={e => updateVideoInWeeklyList(weekList.id, video.id, 'url', e.target.value)}
                                                  className="flex-1 bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none text-sm" 
                                                  placeholder="URL de YouTube"
                                              />
                                              <button onClick={() => removeVideoFromWeeklyList(weekList.id, video.id)} className="text-red-400 hover:text-red-300 p-2">
                                                  <Trash2 size={16} />
                                              </button>
                                          </div>
                                      ))}
                                      {(weekList.videos || []).length === 0 && (
                                          <p className="text-xs text-gray-500 italic">No hay videos en esta semana.</p>
                                      )}
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>

                  {/* Monthly Summaries */}
                  <div className="mt-12 border-t border-gray-700 pt-8">
                      <div className="flex justify-between items-center mb-6">
                          <div>
                              <h3 className="text-xl font-bold text-white">Resumen Mensual de Posiciones</h3>
                              <p className="text-sm text-gray-400">Guarda los rankings consolidados por mes.</p>
                          </div>
                          <button onClick={addMonthlySummary} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-indigo-700 flex items-center text-sm shadow-md transition-all active:scale-95">
                              <Plus size={18} className="mr-1"/> Añadir Resumen Mensual
                          </button>
                      </div>

                      <div className="space-y-6">
                          {(formData.content.topVideos?.monthlySummaries || []).map((summary) => (
                              <div key={summary.id} className="bg-gray-800 p-6 rounded-xl border border-gray-700 relative">
                                  <button onClick={() => removeMonthlySummary(summary.id)} className="absolute top-4 right-4 text-red-400 hover:text-red-300 p-2 hover:bg-red-900/30 rounded-lg transition-colors">
                                      <Trash2 size={18} />
                                  </button>
                                  
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                      <InputGroup label="Mes (e.g. Mayo 2026)">
                                          <input 
                                              type="text" 
                                              value={summary.month || ''} 
                                              onChange={e => updateMonthlySummary(summary.id, 'month', e.target.value)}
                                              className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" 
                                          />
                                      </InputGroup>
                                  </div>
                                  <InputGroup label="Texto Resumen o Análisis">
                                      <textarea 
                                          rows={3}
                                          value={summary.summaryText || ''} 
                                          onChange={e => updateMonthlySummary(summary.id, 'summaryText', e.target.value)}
                                          className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg mb-4" 
                                          placeholder="Un comentario sobre las posiciones de este mes..."
                                      />
                                  </InputGroup>

                                  <div className="flex justify-between items-center mb-4 border-b border-gray-700 pb-2">
                                      <h4 className="text-sm font-bold text-gray-300">Posiciones del Mes</h4>
                                      <button onClick={() => addVideoToMonthlySummary(summary.id)} className="text-xs text-primary font-bold hover:underline">
                                          + Añadir Posición
                                      </button>
                                  </div>

                                  <div className="space-y-3">
                                      {(summary.videos || []).map((video, idx) => (
                                          <div key={video.id} className="flex flex-col md:flex-row items-center gap-3 bg-gray-900 p-3 rounded-lg border border-gray-700">
                                              <span className="font-bold text-gray-500 w-6 text-center">{idx + 1}</span>
                                              <input 
                                                  type="text" 
                                                  value={video.title || ''} 
                                                  onChange={e => updateVideoInMonthlySummary(summary.id, video.id, 'title', e.target.value)}
                                                  className="flex-1 bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none text-sm" 
                                                  placeholder="Artista - Título"
                                              />
                                              <input 
                                                  type="text" 
                                                  value={video.url || ''} 
                                                  onChange={e => updateVideoInMonthlySummary(summary.id, video.id, 'url', e.target.value)}
                                                  className="flex-1 bg-gray-800 border border-gray-700 text-white p-2 rounded focus:border-primary outline-none text-sm" 
                                                  placeholder="URL de YouTube (Opcional)"
                                              />
                                              <button onClick={() => removeVideoFromMonthlySummary(summary.id, video.id)} className="text-red-400 hover:text-red-300 p-2">
                                                  <Trash2 size={16} />
                                              </button>
                                          </div>
                                      ))}
                                      {(summary.videos || []).length === 0 && (
                                          <p className="text-xs text-gray-500 italic">No hay videos en este resumen.</p>
                                      )}
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>

                  <SaveAction />
              </div>
            )}

            {activeTab === 'chat' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader title="Configuración de Chat" subtitle="Convierte la sección de interacción en un chat estilo WhatsApp." />
                
                <div className="bg-gray-800 p-6 rounded-xl border border-gray-700">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="text-lg font-bold text-white">Estado del Chat</h3>
                            <p className="text-sm text-gray-400">Habilita o deshabilita el chat en la vista pública.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={formData.content.chat.enabled} 
                                onChange={(e) => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, enabled: e.target.checked}}}))}
                                className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
                        </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <InputGroup label="Título de la Sección">
                            <input type="text" value={formData.content.chat.title || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, title: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                        <InputGroup label="Nombre del Administrador">
                            <input type="text" value={formData.content.chat.adminName || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, adminName: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                        <InputGroup label="Número de Celular (WhatsApp)">
                            <input type="text" value={formData.content.chat.phoneNumber || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, phoneNumber: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" placeholder="Ej. +50760000000" />
                        </InputGroup>
                        <div className="flex items-center space-x-3 bg-gray-900 p-3 rounded-lg border border-gray-700">
                            <input 
                                type="checkbox" 
                                id="requirePhone" 
                                checked={formData.content.chat.requirePhone} 
                                onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, requirePhone: e.target.checked}}}))} 
                                className="h-5 w-5 accent-primary rounded bg-gray-800 border-gray-600" 
                            />
                            <label htmlFor="requirePhone" className="text-sm font-bold text-gray-300">Solicitar Celular al entrar al Chat (Base de Datos)</label>
                        </div>
                    </div>

                    <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <InputGroup label="Fondo del Chat">
                            <div className="flex space-x-2">
                                <input type="color" value={formData.content.chat.containerBg || '#030712'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, containerBg: e.target.value, messagesBg: e.target.value}}}))} className="h-10 w-12 rounded cursor-pointer border-none bg-transparent" />
                                <input type="text" value={formData.content.chat.containerBg || '#030712'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, containerBg: e.target.value, messagesBg: e.target.value}}}))} className="flex-1 bg-gray-900 border border-gray-600 text-white p-2 rounded-lg text-xs" />
                            </div>
                        </InputGroup>
                        <InputGroup label="Fondo de Cabecera/Input">
                            <div className="flex space-x-2">
                                <input type="color" value={formData.content.chat.inputBg || '#111827'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, inputBg: e.target.value}}}))} className="h-10 w-12 rounded cursor-pointer border-none bg-transparent" />
                                <input type="text" value={formData.content.chat.inputBg || '#111827'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, inputBg: e.target.value}}}))} className="flex-1 bg-gray-900 border border-gray-600 text-white p-2 rounded-lg text-xs" />
                            </div>
                        </InputGroup>
                        <InputGroup label="Color de Texto General">
                            <div className="flex space-x-2">
                                <input type="color" value={formData.content.chat.textColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, textColor: e.target.value}}}))} className="h-10 w-12 rounded cursor-pointer border-none bg-transparent" />
                                <input type="text" value={formData.content.chat.textColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, textColor: e.target.value}}}))} className="flex-1 bg-gray-900 border border-gray-600 text-white p-2 rounded-lg text-xs" />
                            </div>
                        </InputGroup>
                        <div className="flex flex-col justify-end pb-2">
                            <div className="flex space-x-2">
                                <button 
                                    onClick={() => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, containerBg: '#ffffff', messagesBg: '#ffffff', inputBg: '#f3f4f6', textColor: '#1f2937'}}}))}
                                    className="flex-1 bg-white text-gray-900 text-[10px] font-bold py-2 rounded border border-gray-300 hover:bg-gray-100 transition-colors"
                                >
                                    Tema Claro
                                </button>
                                <button 
                                    onClick={() => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, containerBg: '#030712', messagesBg: '#030712', inputBg: '#111827', textColor: '#ffffff'}}}))}
                                    className="flex-1 bg-gray-950 text-white text-[10px] font-bold py-2 rounded border border-gray-700 hover:bg-gray-900 transition-colors"
                                >
                                    Tema Oscuro
                                </button>
                            </div>
                        </div>
                    </div>
                    
                    <div className="mt-6">
                        <InputGroup label="Descripción / Instrucciones">
                            <textarea rows={2} value={formData.content.chat.description || ''} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, description: e.target.value}}}))} className="w-full bg-gray-900 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700">
                        <h3 className="text-sm font-bold text-gray-400 uppercase mb-4">Permisos</h3>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-white flex items-center"><Mic size={16} className="mr-2 text-primary"/> Notas de Voz</span>
                                <input type="checkbox" checked={formData.content.chat.allowVoiceNotes} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, allowVoiceNotes: e.target.checked}}}))} className="w-4 h-4 rounded border-gray-600 bg-gray-900 text-primary focus:ring-primary" />
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-white flex items-center"><Paperclip size={16} className="mr-2 text-primary"/> Archivos</span>
                                <input type="checkbox" checked={formData.content.chat.allowFiles} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, allowFiles: e.target.checked}}}))} className="w-4 h-4 rounded border-gray-600 bg-gray-900 text-primary focus:ring-primary" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 col-span-2">
                        <h3 className="text-sm font-bold text-gray-400 uppercase mb-4">Colores del Chat</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <InputGroup label="Color Burbuja Usuario">
                                <div className="flex space-x-2">
                                    <input type="color" value={formData.content.chat.backgroundColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, backgroundColor: e.target.value}}}))} className="h-10 w-12 rounded cursor-pointer border border-gray-600 bg-transparent" />
                                    <input type="text" value={formData.content.chat.backgroundColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, backgroundColor: e.target.value}}}))} className="flex-1 bg-gray-900 border border-gray-600 text-xs text-white p-2 rounded uppercase" />
                                </div>
                            </InputGroup>
                            <InputGroup label="Color Burbuja Admin">
                                <div className="flex space-x-2">
                                    <input type="color" value={formData.content.chat.primaryColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, primaryColor: e.target.value}}}))} className="h-10 w-12 rounded cursor-pointer border border-gray-600 bg-transparent" />
                                    <input type="text" value={formData.content.chat.primaryColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, primaryColor: e.target.value}}}))} className="flex-1 bg-gray-900 border border-gray-600 text-xs text-white p-2 rounded uppercase" />
                                </div>
                            </InputGroup>
                            <InputGroup label="Color de Acento">
                                <div className="flex space-x-2">
                                    <input type="color" value={formData.content.chat.secondaryColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, secondaryColor: e.target.value}}}))} className="h-10 w-12 rounded cursor-pointer border border-gray-600 bg-transparent" />
                                    <input type="text" value={formData.content.chat.secondaryColor || '#ffffff'} onChange={e => setFormData(prev => ({...prev, content: {...prev.content, chat: {...prev.content.chat, secondaryColor: e.target.value}}}))} className="flex-1 bg-gray-900 border border-gray-600 text-xs text-white p-2 rounded uppercase" />
                                </div>
                            </InputGroup>
                        </div>
                    </div>
                </div>
                <SaveAction />
              </div>
            )}

            {activeTab === 'general' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader title="General / Footer" subtitle="Configura la información del pie de página." />

                {/* ENLACE PARA PANTALLA DE GOOGLE / SMART DISPLAY CARD */}
                <div className="bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 border border-secondary/40 p-5 rounded-2xl shadow-xl space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-secondary/20 text-secondary flex items-center justify-center flex-shrink-0">
                        <Tv size={22} />
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white flex items-center gap-2">
                          Enlace para Pantalla de Google / Smart TV
                          <span className="bg-secondary/20 text-secondary text-[10px] font-black px-2 py-0.5 rounded-full uppercase">Listo para usar</span>
                        </h4>
                        <p className="text-xs text-gray-400">
                          Diseñado para Google Nest Hub (7"/10"), Chromecast, Google TV o cualquier navegador de pantalla inteligente.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href="#/pantalla"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition-all"
                      >
                        <ExternalLink size={14} /> Abrir Pantalla
                      </a>
                    </div>
                  </div>

                  <div className="bg-black/60 p-3 rounded-xl border border-gray-700 flex items-center justify-between gap-3">
                    <input 
                      type="text" 
                      readOnly 
                      value={`${typeof window !== 'undefined' ? window.location.origin : 'https://ais-pre-kkn6qkgcsgj7v5xyziprtq-53201889037.us-west2.run.app'}/#/pantalla`}
                      className="bg-transparent text-secondary text-xs sm:text-sm font-mono flex-1 outline-none truncate"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const link = `${typeof window !== 'undefined' ? window.location.origin : 'https://ais-pre-kkn6qkgcsgj7v5xyziprtq-53201889037.us-west2.run.app'}/#/pantalla`;
                        navigator.clipboard.writeText(link);
                        alert("¡Enlace copiado al portapapeles! Puedes pegarlo en tu Google Nest Hub, TV o navegador.");
                      }}
                      className="px-4 py-1.5 rounded-lg bg-secondary text-primary font-black text-xs hover:bg-yellow-400 flex items-center gap-1 shadow-md transition-all active:scale-95 flex-shrink-0"
                    >
                      <Copy size={13} /> Copiar Enlace
                    </button>
                  </div>
                </div>

                <h3 className="text-md font-bold text-gray-300 uppercase tracking-wide border-b border-gray-700 pb-2 mb-4">Información Principal y Stream</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="md:col-span-2 lg:col-span-4">
                        <InputGroup label="Nombre de la Estación / Título del Sitio">
                        <input type="text" value={formData.general.stationName || ''} onChange={e => setFormData(prev => ({...prev, general: {...prev.general, stationName: e.target.value}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" placeholder="Ej: Buenísima 98.7 FM" />
                        </InputGroup>
                    </div>



                    <InputGroup label="Email de Contacto">
                    <input type="email" value={formData.general.contactEmail || ''} onChange={e => setFormData(prev => ({...prev, general: {...prev.general, contactEmail: e.target.value}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                    </InputGroup>
                    <InputGroup label="Teléfono">
                    <input type="text" value={formData.general.contactPhone || ''} onChange={e => setFormData(prev => ({...prev, general: {...prev.general, contactPhone: e.target.value}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                    </InputGroup>
                    <InputGroup label="Ciudad">
                    <input type="text" value={formData.general.city || ''} onChange={e => setFormData(prev => ({...prev, general: {...prev.general, city: e.target.value}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                    </InputGroup>
                    <InputGroup label="País">
                    <input type="text" value={formData.general.country || ''} onChange={e => setFormData(prev => ({...prev, general: {...prev.general, country: e.target.value}}))} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                    </InputGroup>
                    <div className="md:col-span-2 lg:col-span-4">
                        <InputGroup label="Descripción SEO (Meta Description para buscadores y redes)">
                        <textarea 
                          rows={2}
                          value={formData.general.metaDescription || ''} 
                          onChange={e => setFormData(prev => ({...prev, general: {...prev.general, metaDescription: e.target.value}}))} 
                          className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg text-sm" 
                          placeholder="Ej: Escucha BUENÍSIMA en vivo, la radio de la buena vibra. Música, programación, noticias y entretenimiento las 24 horas." 
                        />
                        </InputGroup>
                    </div>
                </div>
                <h3 className="text-md font-bold text-gray-300 uppercase tracking-wide border-b border-gray-700 pb-2 mb-4 mt-8">Redes Sociales</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                     {(['instagram', 'tiktok', 'youtube', 'whatsapp'] as const).map(key => (
                        <InputGroup key={key} label={key.charAt(0).toUpperCase() + key.slice(1)}>
                            <input type="text" value={formData.social[key] || ''} onChange={e => setFormData(prev => {
                                const newSocial = { ...prev.social, [key]: e.target.value };
                                return { ...prev, social: newSocial as any };
                            })} className="w-full bg-gray-800 border border-gray-600 text-white p-2.5 rounded-lg" />
                        </InputGroup>
                     ))}
                </div>
                <SaveAction />
              </div>
            )}

            {activeTab === 'database' && (
              <div className="space-y-6 animate-fade-in">
                <SectionHeader 
                  title="Copias de Seguridad y Respaldo de Datos" 
                  subtitle="Descarga copias de seguridad de tu web para proteger tus imágenes, contenidos y configuraciones." 
                />

                {/* Information banner */}
                <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-2xl p-5 flex items-start gap-4">
                  <div className="p-3 bg-emerald-500/20 rounded-xl text-emerald-400 flex-shrink-0">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h3 className="text-white font-bold text-base mb-1">Protección Total de Contenido Activada</h3>
                    <p className="text-gray-300 text-xs sm:text-sm leading-relaxed">
                      Todas tus imágenes, textos, colores y enlaces se guardan automáticamente en tu base de datos Firestore y en copias de seguridad locales.
                      El sistema está protegido para <strong>nunca reemplazar por defecto las imágenes ni cambios ya hechos</strong>.
                    </p>
                  </div>
                </div>

                {/* Action Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Export Backup Card */}
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 flex flex-col justify-between shadow-xl">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3 text-secondary">
                        <div className="p-2.5 bg-secondary/10 rounded-xl">
                          <Download size={24} />
                        </div>
                        <h4 className="text-lg font-bold text-white">Descargar Copia de Seguridad (JSON)</h4>
                      </div>
                      <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
                        Exporta un archivo completo con todas tus imágenes, textos, diapositivas del banner, lista de aliados, noticias y diseño. Puedes guardar este archivo en tu computador como respaldo seguro.
                      </p>
                    </div>

                    <div className="mt-6">
                      <button
                        onClick={handleExportBackup}
                        className="w-full flex items-center justify-center gap-2 bg-secondary hover:bg-secondary/90 text-primary px-6 py-3.5 rounded-xl font-bold transition-all shadow-lg hover:scale-[1.02] active:scale-95 text-sm"
                      >
                        <Download size={18} />
                        <span>Descargar Archivo JSON de Respaldo</span>
                      </button>
                    </div>
                  </div>

                  {/* Import Backup Card */}
                  <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 flex flex-col justify-between shadow-xl">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3 text-primary">
                        <div className="p-2.5 bg-primary/20 rounded-xl text-purple-300">
                          <Upload size={24} />
                        </div>
                        <h4 className="text-lg font-bold text-white">Restaurar desde Copia de Seguridad</h4>
                      </div>
                      <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
                        Si alguna vez necesitas recuperar tu trabajo en otro navegador o volver a un estado anterior, selecciona un archivo de respaldo JSON descargado previamente.
                      </p>
                    </div>

                    <div className="mt-6">
                      <label className="w-full flex items-center justify-center gap-2 bg-gray-800 hover:bg-gray-700 text-white border border-gray-700 hover:border-gray-600 px-6 py-3.5 rounded-xl font-bold cursor-pointer transition-all shadow-lg hover:scale-[1.02] active:scale-95 text-sm">
                        <Upload size={18} className="text-purple-300" />
                        <span>Restaurar Archivo JSON</span>
                        <input
                          type="file"
                          accept=".json"
                          onChange={handleImportBackup}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* State Diagnostic Card */}
                <div className="bg-gray-900/60 border border-gray-800 rounded-2xl p-6">
                  <h4 className="text-sm font-bold text-gray-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Database size={16} className="text-secondary" />
                    Resumen del Contenido Guardado
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800/80 text-center">
                      <span className="block text-2xl font-black text-white">{formData.content.hero?.length || 0}</span>
                      <span className="text-[11px] text-gray-400 font-medium">Diapositivas Banner</span>
                    </div>
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800/80 text-center">
                      <span className="block text-2xl font-black text-white">{formData.content.gallery?.images?.length || 0}</span>
                      <span className="text-[11px] text-gray-400 font-medium">Fotos en Galería</span>
                    </div>
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800/80 text-center">
                      <span className="block text-2xl font-black text-white">{formData.content.clients?.length || 0}</span>
                      <span className="text-[11px] text-gray-400 font-medium">Aliados / Clientes</span>
                    </div>
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800/80 text-center">
                      <span className="block text-2xl font-black text-white">{formData.content.news?.articles?.length || 0}</span>
                      <span className="text-[11px] text-gray-400 font-medium">Noticias Guardadas</span>
                    </div>
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800/80 text-center">
                      <span className="block text-2xl font-black text-white">{formData.content.podcast?.episodes?.length || 0}</span>
                      <span className="text-[11px] text-gray-400 font-medium">Episodios Podcast</span>
                    </div>
                    <div className="bg-gray-950 p-4 rounded-xl border border-gray-800/80 text-center">
                      <span className="block text-2xl font-black text-white">{formData.content.topVideos?.videos?.length || 0}</span>
                      <span className="text-[11px] text-gray-400 font-medium">Videos Virales</span>
                    </div>
                  </div>
                </div>

                <SaveAction />
              </div>
            )}

            {activeTab === 'auth' && <AdminAuthManager />}
            
        </div>
      </main>

      {/* Video Preview Modal */}
      {previewVideo && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl animate-fade-in">
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 bg-gray-800/60">
                    <div className="flex items-center gap-2">
                        <Youtube className="text-red-500" size={20} />
                        <h3 className="font-bold text-white text-base truncate max-w-md">
                            {previewVideo.title || 'Vista Previa de Video'}
                        </h3>
                    </div>
                    <button 
                        onClick={() => setPreviewVideo(null)}
                        className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-gray-700 transition"
                    >
                        <X size={20} />
                    </button>
                </div>
                <div className="p-6">
                    <div className="relative aspect-video rounded-xl overflow-hidden bg-black border border-gray-800 shadow-inner">
                        {getYouTubeIdAndThumb(previewVideo.url).embedUrl ? (
                            <iframe 
                                src={getYouTubeIdAndThumb(previewVideo.url).embedUrl!} 
                                title={previewVideo.title || 'Video Player'}
                                className="w-full h-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                            />
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-500">
                                <p>No se pudo cargar el reproductor para este enlace.</p>
                            </div>
                        )}
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs text-gray-400">
                        <span className="truncate max-w-md font-mono">{previewVideo.url}</span>
                        <a 
                            href={previewVideo.url} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-red-400 hover:underline flex items-center gap-1 font-bold"
                        >
                            <ExternalLink size={14} /> Abrir en YouTube
                        </a>
                    </div>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};