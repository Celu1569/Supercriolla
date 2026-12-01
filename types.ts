export interface SocialLinks {
  instagram: string;
  tiktok: string;
  youtube: string;
  whatsapp: string;
}

export interface PodcastEpisode {
  id: string;
  title: string;
  date: string;
  image: string;
  videoUrl: string; // YouTube URL or MP4 URL
}

export interface ProgramEpisode {
  id: string;
  title: string;
  date: string;
  guestImage?: string;
  audioUrl: string;
}

export interface AnnouncerSocialLinks {
  instagram?: string;
  tiktok?: string;
  facebook?: string;
  twitter?: string;
  whatsapp?: string;
  youtube?: string;
}

export interface ProgramItem {
  id: string;
  title: string;
  description: string;
  schedule: string;
  announcerName?: string; // Announcer name (e.g. Kenny García)
  announcerImage?: string; // Image of the announcer
  socialLinks?: AnnouncerSocialLinks; // Direct social media for the announcer
  icon?: string; // Optional icon name from lucide
  episodes?: ProgramEpisode[]; // Recorded audio episodes
}

export interface ProgramConfig {
  title: string;
  description: string;
  programs: ProgramItem[];
  weekendPrograms?: ProgramItem[]; // New: Programming for weekends
  layoutStyle?: 'grid' | 'list' | 'cards' | 'modern'; // New: Template selection
  autoPlay?: boolean;
  interval?: number;
  direction?: 'horizontal' | 'vertical';
  infiniteLoop?: boolean;
  scrollStep?: number;
  pauseOnHover?: boolean;
  scrollMode?: 'continuous' | 'step'; // Continuous infinite glide vs step-by-step
  speed?: number; // Glide speed in px/s for continuous mode
}

export interface PodcastConfig {
  title: string;
  description: string;
  liveUrl: string;
  isLive: boolean; // Toggle to show "LIVE" badge
  episodes: PodcastEpisode[];
}

export interface ChatMessage {
  id: string;
  sender: string;
  senderPhone?: string;
  text?: string;
  audioUrl?: string;
  fileUrl?: string;
  fileName?: string;
  timestamp: string;
  isAdmin?: boolean;
}

export interface ChatConfig {
  title: string;
  description: string;
  enabled: boolean;
  allowVoiceNotes: boolean;
  allowFiles: boolean;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  adminName: string;
  phoneNumber: string;
  requirePhone?: boolean;
  containerBg?: string;
  messagesBg?: string;
  inputBg?: string;
  textColor?: string;
}

export interface GalleryItem {
  id: string;
  url: string;
  type?: 'image' | 'instagram' | 'tiktok' | 'youtube';
  format: 'landscape' | 'portrait'; // 16:9 or 9:16
  caption?: string;
}

export interface GalleryConfig {
  title: string;
  description: string;
  mode?: 'manual' | 'widget';
  widgetCode?: string;
  images: GalleryItem[];
}

export interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  alignment: 'left' | 'center' | 'right'; // Horizontal alignment
  verticalAlignment?: 'top' | 'center' | 'bottom'; // Vertical alignment
  contentMaxWidth?: number; // Max width in pixels for the text container
  offsetX?: number; // X offset in pixels
  offsetY?: number; // Y offset in pixels
  
  // Title styles
  titleColor: string;
  titleSize: number;
  titleFont?: FontFamily;
  titleBold?: boolean;
  titleHighlight?: boolean;
  titleHighlightColor?: string;
  titleShadow?: 'none' | 'soft' | 'strong';
  titleOutline?: 'none' | 'light' | 'dark' | 'custom';
  titleOutlineColor?: string;
  titleOutlineWidth?: number;
  
  // Subtitle styles
  subtitleColor: string;
  subtitleSize: number;
  subtitleFont?: FontFamily;
  subtitleBold?: boolean;
  subtitleHighlight?: boolean;
  subtitleHighlightColor?: string;
  subtitleShadow?: 'none' | 'soft' | 'strong';
  subtitleOutline?: 'none' | 'light' | 'dark' | 'custom';
  subtitleOutlineColor?: string;
  subtitleOutlineWidth?: number;

  // Legacy (keep for now to avoid breaking changes during migration)
  textColor?: string; 
  textShadow?: 'none' | 'soft' | 'strong';
  textOutline?: 'none' | 'light' | 'dark';

  showButton: boolean; // Enable/Disable CTA
  buttonText: string;
  buttonLink: string;
  buttonColor: string; // Background color of button
  buttonTextColor: string; // Text color of button
}

export interface NavItemConfig {
    id: string;
    label: string;
    visible: boolean;
    link?: string; // e.g. '#podcast', '#news', 'https://...'
    children?: NavItemConfig[]; // For dropdowns
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  date: string;
  image: string;
  author?: string;
  category?: string;
  isPublished: boolean;
  url?: string;
  isRss?: boolean;
}

export interface RssFeed {
  id: string;
  name: string;
  url: string;
}

export interface TopVideo {
  id: string;
  title: string;
  url: string;
}

export interface WeeklyTopList {
  id: string;
  date: string; // e.g. "Semana del 10 al 16 de Mayo 2026"
  videos: TopVideo[];
}

export interface MonthlyTopSummary {
  id: string;
  month: string; // e.g. "Mayo 2026"
  summaryText: string;
  videos: TopVideo[]; // Top videos of the month
}

export interface TopVideosConfig {
  enabled: boolean;
  title: string;
  description: string;
  videos: TopVideo[];
  history?: WeeklyTopList[]; // Make optional for backward compatibility
  monthlySummaries?: MonthlyTopSummary[]; // Make optional for backward compatibility
}

export interface NewsConfig {
  title: string;
  description: string;
  articles: NewsItem[];
  rssFeeds?: RssFeed[];
}

export interface NavigationConfig {
    logoUrl: string;
    showLogo: boolean;
    showTitle?: boolean;
    headerTitle?: string;
    logoHeight: number; // Control logo size in pixels
    navBackgroundColor: string;
    navTextColor: string;
    navActiveColor: string; // New: Color for active/highlighted item
    navFontSize?: number; // New: Control font size of menu items
    items: NavItemConfig[];
}

export type FontFamily = 
  | 'Inter' 
  | 'Playfair Display' 
  | 'Lato' 
  | 'Montserrat' 
  | 'Roboto' 
  | 'Open Sans' 
  | 'Poppins' 
  | 'Oswald' 
  | 'Raleway' 
  | 'Merriweather' 
  | 'Nunito' 
  | 'Ubuntu' 
  | 'PT Sans' 
  | 'Source Sans 3' 
  | 'Roboto Slab' 
  | 'Lora' 
  | 'Work Sans' 
  | 'Quicksand' 
  | 'Fira Sans' 
  | 'Barlow'
  | 'Helvetica';

export interface RibbonConfig {
  id: string;
  text: string;
  fontFamily: FontFamily;
  fontSize: number;
  textColor: string;
  backgroundColor: string;
  speed: number; // For marquee effect if desired, or just static
  visible: boolean;
}

export interface Client {
  id: string;
  name: string;
  bannerUrl: string;
  whatsapp: string;
  instagram?: string;
  tiktok?: string;
  website?: string;
  address?: string;
  mapUrl?: string;
  productImages: string[];
}

export interface AutoDJTrack {
  id: string;
  url: string;
  title: string;
}

export interface AdBannerSlide {
  id: string;
  imageUrl: string;
  linkUrl?: string;
  caption?: string;
}

export interface AdBannerItem {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl?: string;
  format: 'vertical' | 'square'; // 'vertical' (e.g. 160x600, 300x600) or 'square' (e.g. 300x250, 300x300)
  active: boolean;
  displayMode?: 'single' | 'slider'; // 'single' = imagen/GIF único, 'slider' = varias imágenes/GIFs rotando
  slides?: AdBannerSlide[];
  sliderIntervalSeconds?: number;
}

export interface AdvertisingConfig {
  enabled: boolean; // activar o desactivar
  position: 'left' | 'right'; // lado izquierdo o derecho
  title?: string;
  banners: AdBannerItem[];
}

export interface SongRequestConfig {
  enabled: boolean;
  whatsappNumber: string; // e.g. "04241555789"
  title?: string;
  subtitle?: string;
  showLocationField?: boolean;
  requireLocation?: boolean;
  locationLabel?: string;
  locationPlaceholder?: string;
  suggestedLocations?: string;
}

export type PushCategory = 'live' | 'promo' | 'contest' | 'news' | 'alert';

export interface LivePushNotification {
  id: string;
  title: string;
  message: string;
  category?: PushCategory;
  badgeText?: string;
  imageUrl?: string;
  actionLabel?: string;
  actionUrl?: string;
  playSound?: boolean;
  durationSeconds?: number;
  sentAt: string;
  active: boolean;
}

export interface PushNotificationsConfig {
  enabled: boolean;
  showOptInPrompt: boolean;
  optInTitle?: string;
  optInSubtitle?: string;
  optInButtonText?: string;
  defaultIconUrl?: string;
  playSound?: boolean;
  defaultDurationSeconds?: number;
  activeNotification?: LivePushNotification | null;
  history?: LivePushNotification[];
}

export type VisualizerMode =
  | 'continuous_line'
  | 'smooth_bars'
  | 'mirror_wave'
  | 'neon_glow'
  | 'classic_vu';

export interface VisualizerProfile {
  id: string;
  name: string;
  mode: VisualizerMode;
  baseColor: string;
  midColor: string;
  peakColor: string;
  lineThickness?: number;
  sensitivity?: number;
  heightPx?: number;
  showPeakLine?: boolean;
}

export interface SongInsightsSource {
  title: string;
  uri: string;
}

export interface SongInsightsData {
  found: boolean;
  title: string;
  artist: string;
  year?: string;
  genre?: string;
  artistInfo?: string;
  songStory?: string;
  anecdote?: string;
  sources?: SongInsightsSource[];
  reason?: string;
}

export interface PlayerSponsorMention {
  id: string;
  businessName: string;
  message: string;
  ctaLabel?: string;
  ctaUrl?: string;
  badgeText?: string;
  active: boolean;
}

export interface SongInsightsConfig {
  enabled: boolean;
  panelTitle?: string;
  dataSourceMode?: 'free' | 'gemini';
  allowListenerToggle?: boolean;
  showArtistInfo?: boolean;
  showSongStory?: boolean;
  showAnecdotes?: boolean;
  showSources?: boolean;
  autoRotateTabs?: boolean;
  rotationSeconds?: number;
  positiveMessages?: string[];
  enableSponsorMentions?: boolean;
  sponsorFrequency?: 'fallback_only' | 'interleave' | 'sponsors_only';
  sponsorMentions?: PlayerSponsorMention[];
}

export interface RadioPlayerConfig {
  showAnalyzer: boolean;
  showMetadata: boolean;
  showCover: boolean;
  showSongInsights?: boolean;
  songInsightsConfig?: SongInsightsConfig;
  videoMode: boolean;
  videoUrl: string;
  videoWidth?: number;
  videoHeight?: number;
  videoLayout?: 'compact' | 'full';
  playerStyle?: 'modern' | 'card' | 'retro' | 'compact' | 'sticky';
  customCoverUrl?: string;
  slogan?: string;
  autoDJTracks?: AutoDJTrack[];
  autoDJMode?: 'alphabetical' | 'random';
  enableAutoMetadata?: boolean;
  visualizer?: VisualizerProfile;
  visualizerProfiles?: VisualizerProfile[];
  activeVisualizerProfileId?: string;
}

export type SeasonThemeId =
  | 'default'
  | 'christmas'
  | 'new_year'
  | 'valentine'
  | 'carnival'
  | 'summer'
  | 'autumn'
  | 'halloween'
  | 'custom';

export type VisualEffectId =
  | 'snow'
  | 'christmas_lights'
  | 'ornaments'
  | 'confetti'
  | 'sparkles'
  | 'fireworks'
  | 'hearts'
  | 'leaves'
  | 'bubbles'
  | 'aurora'
  | 'bats';

export type BackgroundStyleType = 'theme' | 'solid' | 'gradient' | 'image';

export interface SeasonalBackgroundConfig {
  enabled: boolean;
  season: SeasonThemeId;
  backgroundType: BackgroundStyleType;
  backgroundColor?: string;
  gradientStart?: string;
  gradientEnd?: string;
  gradientDirection?: string;
  backgroundImageUrl?: string;
  backgroundFixed?: boolean;
  overlayOpacity?: number;
  overlayColor?: string;
  effects: VisualEffectId[];
  effectIntensity?: 'low' | 'medium' | 'high';
}

export interface SiteConfig {
  general: {
    stationName: string;
    streamUrl: string;
    logoUrl: string; // Deprecated in favor of navigation.logoUrl, kept for legacy compatibility
    contactEmail: string;
    contactPhone: string;
    city?: string;
    country?: string;
    metaDescription?: string;
  };
  navigation: NavigationConfig;
  appearance: {
    themeMode: 'light' | 'dark';
    primaryColor: string;
    secondaryColor: string;
    headingColor: string; // New: Global color for H1, H2, H3
    backgroundColor: string;
    textColor: string;
    headingFont: FontFamily;
    bodyFont: FontFamily;
    defaultViewMode?: 'web' | 'app';
    showViewModeToggle?: boolean;
    radioPlayer?: RadioPlayerConfig; // New: Advanced styling for Radio Player
    seasonal?: SeasonalBackgroundConfig; // Seasonal themes, backgrounds & visual effects
  };
  content: {
    hero: HeroSlide[]; 
    heroInterval: number; // New: Duration in milliseconds for each slide
    podcast: PodcastConfig;
    program: ProgramConfig;
    gallery: GalleryConfig;
    chat: ChatConfig; // Replaces donations
    ribbons: RibbonConfig[]; // New: Multiple text ribbons below hero
    clients?: Client[]; // New: Client gallery
    news?: NewsConfig; // New: News section
    topVideos?: TopVideosConfig; // Más viral y comentado
  };
  layout?: {
    sections: {
      id: string; // 'hero', 'topvideos', 'ribbons', 'podcast', 'program', 'gallery', 'news', 'clients', 'chat', 'contact'
      visible: boolean;
    }[];
  };
  advertising?: AdvertisingConfig;
  songRequest?: SongRequestConfig;
  pushNotifications?: PushNotificationsConfig;
  whatsappDriveSync?: {
    fileId?: string;
    fileName?: string;
    mimeType?: string;
    preferredEmail?: string;
    autoSyncOnConnect?: boolean;
  };
  social: SocialLinks;
}

export interface CityDailyStat {
  key: string;
  name: string;
  region?: string;
  lat: number;
  lng: number;
  sessions: number;
  seconds: number;
}

export interface CountryDailyStat {
  code: string;
  name: string;
  sessions: number;
  seconds: number;
  lat?: number;
  lng?: number;
  cities?: Record<string, CityDailyStat>;
}

export interface SectionDailyStat {
  id: string;
  seconds: number;
  views: number;
}

export interface DailyListenerStat {
  date: string;           // 'YYYY-MM-DD'
  totalListeners: number; // Recorded listener sessions/plays
  peakListeners: number;  // Highest simultaneous listener count observed
  songRequests: number;   // WhatsApp song requests sent
  chatMessages: number;   // Chat messages logged that day
  whatsappMessages?: number; // Synced WhatsApp messages from Google Drive
  totalSeconds?: number;  // Total connection duration in seconds
  countries?: Record<string, CountryDailyStat>;
  sections?: Record<string, SectionDailyStat>;
  updatedAt: string;      // ISO string
}

export interface WhatsAppSyncedMessage {
  id: string;
  timestampIso: string;
  dateKey: string;        // 'YYYY-MM-DD'
  timeLabel: string;      // 'HH:mm'
  sender: string;
  phone?: string;
  text: string;
  isSongRequest: boolean;
  location?: string;
}

export interface WhatsAppDailyMetric {
  messages: number;
  songRequests: number;
  uniqueSenders: number;
}

export interface WhatsAppDriveSyncSummary {
  fileId: string;
  fileName: string;
  mimeType: string;
  detectedFormat: 'json' | 'csv' | 'whatsapp-txt';
  lastSyncedAt: string;
  syncedByEmail?: string;
  totalMessages: number;
  uniqueContacts: number;
  songRequestsDetected: number;
  dailyCounts: Record<string, WhatsAppDailyMetric>;
  recentMessages: WhatsAppSyncedMessage[];
}