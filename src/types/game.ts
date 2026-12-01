export type NavSection = 'Home' | 'Games' | 'Movies' | 'Apps' | 'Anime' | 'AI';

export type SearchEngine = 'google' | 'duckduckgo';

export type UnblockerMode = 'auto' | 'always' | 'direct';

export interface UnblockerSettings {
  enabled: boolean;
  mode: UnblockerMode;
  customGateway: string;
}

export type GameIconType =
  | 'dino'
  | '2048'
  | 'snake'
  | 'flappy'
  | 'blocks'
  | 'minesweeper'
  | 'bricks'
  | 'space'
  | 'movie-vault'
  | 'movie-trivia'
  | 'app-calc'
  | 'app-notes'
  | 'app-timer'
  | 'app-synth'
  | 'app-unblocker'
  | 'app-snapchat'
  | 'app-tiktok'
  | 'app-youtube'
  | 'app-discord'
  | 'app-spotify'
  | 'app-instagram'
  | 'app-twitch'
  | 'app-photopea'
  | 'app-excalidraw'
  | 'app-desmos'
  | 'app-geogebra'
  | 'app-wikipedia'
  | 'app-webamp'
  | 'anime-list'
  | 'anime-quiz'
  | 'anime-sketch'
  | 'ai-prompt'
  | 'ai-bot'
  | 'ai-grid'
  | 'ai-chatgpt'
  | 'ai-gemini'
  | 'ai-claude'
  | 'cookie'
  | 'snow-rider'
  | 'nitro-car'
  | 'gta-5'
  | 'worldguessr'
  | 'granny'
  | 'minecraft'
  | 'eaglercraft'
  | 'roblox'
  | 'smash-karts'
  | 'krunker'
  | 'shell-shockers'
  | 'paper-io'
  | 'hole-io'
  | 'alchemy'
  | 'sandspiel'
  | 'subway-surfers'
  | '1v1-lol'
  | 'geometry-dash'
  | 'basketball'
  | 'run-3'
  | 'ovo'
  | 'rooftop'
  | 'boxing'
  | 'vex-8'
  | 'fruit-ninja'
  | 'mr-bullet'
  | 'fishing'
  | 'soccer'
  | 'bloxd'
  | 'slither'
  | 'diep'
  | 'skribbl'
  | 'ev-io'
  | 'kirka'
  | 'deadshot'
  | 'narrow-one'
  | 'zombs'
  | 'yohoho'
  | 'territorial'
  | 'drift'
  | 'chess'
  | 'custom';

export interface GameEntry {
  id: string;
  title: string;
  section?: Exclude<NavSection, 'Home'>;
  category: string;
  description: string;
  controls: string;
  iframeUrl: string;
  htmlContent?: string;
  sandbox?: string;
  useProxy?: boolean;
  externalLaunch?: boolean;
  accentColor: string;
  iconType?: GameIconType;
  thumbnailUrl?: string;
  year?: string;
  jsonPath?: string;
  isCustom?: boolean;
}

export interface BrowserTab {
  tabId: string;
  history: string[];
  historyIndex: number;
  reloadKey: number;
}
