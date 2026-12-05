import { Poll, PollOption, PollResults } from '../types';
import { pollApi } from './api';
import movieHeroImg from '../assets/cinema/movie-hero.jpg';
import theatreImaxImg from '../assets/cinema/theatre-imax.jpg';
import theatreDuskImg from '../assets/cinema/theatre-dusk.jpg';
import theatreFoyerImg from '../assets/cinema/theatre-foyer.jpg';
import theatreVipLoungeImg from '../assets/cinema/theatre-vip-lounge.jpg';
import theatreMarqueeImg from '../assets/cinema/theatre-marquee.jpg';
import theatreReclinersImg from '../assets/cinema/theatre-recliners.jpg';
import foodDinnerImg from '../assets/cinema/food-dinner.jpg';

import posterRomance from '../assets/cinema/poster-romance.jpg';
import posterTrain from '../assets/cinema/poster-train.jpg';
import posterWarrior from '../assets/cinema/poster-warrior.jpg';
import posterEspionage from '../assets/cinema/poster-espionage.jpg';
import posterStarlight from '../assets/cinema/poster-starlight.jpg';
import posterEpic from '../assets/cinema/poster-epic.jpg';
import posterFriends from '../assets/cinema/poster-friends.jpg';
import posterVillage from '../assets/cinema/poster-village.jpg';

export type PollContentTheme = 'theatre' | 'movie' | 'food' | 'confirmation' | 'outing' | 'sports' | 'general';

export type PollSelectionMode =
  | 'movie_selection'
  | 'theater_selection'
  | 'hotel_selection'
  | 'confirmation_selection';

export interface PollSelectionOptionMeta {
  value: PollSelectionMode;
  label: string;
  categoryName: string;
  theme: PollContentTheme;
  helperText: string;
}

export const POLL_SELECTION_OPTIONS: PollSelectionOptionMeta[] = [
  {
    value: 'movie_selection',
    label: 'Movie Selection',
    categoryName: 'Movie Selection',
    theme: 'movie',
    helperText: 'Cinema Edition — fetches original movie posters online while typing',
  },
  {
    value: 'theater_selection',
    label: 'Theater Selection',
    categoryName: 'Theater Selection',
    theme: 'theatre',
    helperText: 'Auto-adds theaters from your theaters folder with matching images (editable)',
  },
  {
    value: 'hotel_selection',
    label: 'Hotel Selection',
    categoryName: 'Hotel Selection',
    theme: 'food',
    helperText: 'Auto-adds hotels from your hotel folder with matching images (editable)',
  },
  {
    value: 'confirmation_selection',
    label: 'Confirmation Selection',
    categoryName: 'Confirmation Selection',
    theme: 'confirmation',
    helperText: 'Yes / No style confirmation options',
  },
];

export function selectionModeToTheme(mode?: PollSelectionMode | null): PollContentTheme | null {
  switch (mode) {
    case 'movie_selection':
      return 'movie';
    case 'theater_selection':
      return 'theatre';
    case 'hotel_selection':
      return 'food';
    case 'confirmation_selection':
      return 'confirmation';
    default:
      return null;
  }
}

export function selectionModeToCategoryName(mode: PollSelectionMode): string {
  const found = POLL_SELECTION_OPTIONS.find((opt) => opt.value === mode);
  return found ? found.categoryName : 'Movie Selection';
}

export function categoryNameToSelectionMode(categoryName?: string | null): PollSelectionMode | null {
  const normalized = (categoryName || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!normalized) return null;
  if (normalized === 'movie selection' || normalized === 'cinema edition') {
    return 'movie_selection';
  }
  if (normalized === 'theater selection' || normalized === 'theatre selection') {
    return 'theater_selection';
  }
  if (normalized === 'hotel selection' || normalized === 'dining & food' || normalized === 'dining food') {
    return 'hotel_selection';
  }
  if (normalized === 'confirmation selection' || normalized === 'confirmation choice') {
    return 'confirmation_selection';
  }
  return null;
}

export interface PollLikeInput {
  title?: string;
  description?: string | null;
  category_name?: string | null;
  selection_mode?: PollSelectionMode | null;
  cover_image?: string | null;
  voting_type?: string;
  options?: Array<Pick<PollOption, 'text'> & { id?: number }>;
}

export const MOVIE_HERO_IMAGE = movieHeroImg;
export const THEATRE_HERO_IMAGE = theatreImaxImg;
export const FOOD_HERO_IMAGE = foodDinnerImg;
export const OUTING_HERO_IMAGE = posterFriends;

interface StoredAssetEntry {
  stem: string;
  displayName: string;
  stemNorm: string;
  url: string;
  allTokens: string[];
  coreTokens: string[];
  coreNorm: string;
  aliasesNorm: string[];
}

const STORED_NOISE_TOKENS = new Set([
  'the', 'and', 'hotel', 'hotels', 'restaurant', 'restaurants',
  'theater', 'theatre', 'theaters', 'theatres', 'cinema', 'cinemas',
  'multiplex', 'resort', 'resorts', 'dining',
]);

const STORED_ALIASES: Record<string, string[]> = {
  annapoorani_theater: ['a square', 'asquare', 'annapoorani', 'annapurani'],
  marinaa_hotel: ['marina', 'marinaa'],
  street_arabiya: ['street arabia', 'arabiya', 'arabia'],
  thindal_punjabi: ['thindal', 'punjabi', 'panjabi'],
  ammayi_veedu: ['ammayi', 'amayi', 'veedu'],
  sri_sakthi_cinemas: ['sakthi', 'shakti', 'sri sakthi', 'srisakthi'],
  sangeetha_theater: ['sangeetha', 'sangeeta'],
  anna_theater: ['anna'],
  taj_restaurant: ['taj'],
};

function bigrams(value: string): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < value.length - 1; i += 1) {
    const pair = value.slice(i, i + 2);
    map.set(pair, (map.get(pair) || 0) + 1);
  }
  return map;
}

function diceSimilarity(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return 0;
  if (a === b) return 1;
  const aPairs = bigrams(a);
  const bPairs = bigrams(b);
  let overlap = 0;
  aPairs.forEach((count, pair) => {
    overlap += Math.min(count, bPairs.get(pair) || 0);
  });
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

function formatAssetDisplayName(stem: string): string {
  return stem
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function parseStoredGlob(globResult: Record<string, string>): StoredAssetEntry[] {
  return Object.entries(globResult).map(([filePath, url]) => {
    const fileName = filePath.split('/').pop() || '';
    const stem = fileName.replace(/\.[^.]+$/, '').toLowerCase();
    const tokens = stem.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
    const coreTokens = tokens.filter((t) => !STORED_NOISE_TOKENS.has(t));
    const finalCore = coreTokens.length > 0 ? coreTokens : tokens;
    const aliases = STORED_ALIASES[stem] || [];
    return {
      stem,
      displayName: formatAssetDisplayName(stem),
      stemNorm: tokens.join(''),
      url,
      allTokens: tokens,
      coreTokens: finalCore,
      coreNorm: finalCore.join(''),
      aliasesNorm: aliases.map((a) => a.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean),
    };
  });
}

const HOTEL_STORED_GLOB = import.meta.glob('../assets/hotel/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const THEATER_STORED_GLOB = import.meta.glob('../assets/theaters/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const STORED_HOTEL_IMAGES = parseStoredGlob(HOTEL_STORED_GLOB);
const STORED_THEATER_IMAGES = parseStoredGlob(THEATER_STORED_GLOB);

function isAutoOrPlaceholderOptions(options: Array<{ text: string }>): boolean {
  if (options.length === 0) return true;
  const presetNames = new Set([
    ...STORED_THEATER_IMAGES.map((e) => e.displayName.toLowerCase()),
    ...STORED_HOTEL_IMAGES.map((e) => e.displayName.toLowerCase()),
    'yes',
    'no',
    'rate on scale 1 to 10',
  ]);
  return options.every((opt) => {
    const t = (opt.text || '').trim().toLowerCase();
    return !t || /^option\s*\d+$/i.test(t) || presetNames.has(t);
  });
}

/**
 * Computes the next option list when switching the Poll Options dropdown mode.
 * Returns null if existing custom options should be preserved.
 */
export function getNextOptionsForSelectionMode(
  nextMode: PollSelectionMode,
  currentOptions: Array<{ text: string }>
): { text: string }[] | null {
  if (nextMode === 'theater_selection') {
    return STORED_THEATER_IMAGES.length > 0
      ? STORED_THEATER_IMAGES.map((entry) => ({ text: entry.displayName }))
      : null;
  }
  if (nextMode === 'hotel_selection') {
    return STORED_HOTEL_IMAGES.length > 0
      ? STORED_HOTEL_IMAGES.map((entry) => ({ text: entry.displayName }))
      : null;
  }
  if (nextMode === 'confirmation_selection') {
    return currentOptions.length < 2 || isAutoOrPlaceholderOptions(currentOptions)
      ? [{ text: 'Yes' }, { text: 'No' }]
      : null;
  }
  if (isAutoOrPlaceholderOptions(currentOptions)) {
    return [{ text: 'Option 1' }, { text: 'Option 2' }];
  }
  return null;
}

function matchStoredImageByName(optionText: string, entries: StoredAssetEntry[]): string | null {
  const trimmed = (optionText || '').trim().toLowerCase();
  if (!trimmed || /^option\s*\d*$/i.test(trimmed)) return null;

  const optTokens = trimmed.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  const searchTokens = optTokens.filter((t) => !STORED_NOISE_TOKENS.has(t));
  const rawNorm = trimmed.replace(/[^a-z0-9]/g, '');

  // If user only typed a generic venue word like "hotel" or "theater", wait for name letters
  if (optTokens.length > 0 && searchTokens.length === 0) {
    return null;
  }

  const searchNorm = searchTokens.length > 0 ? searchTokens.join('') : rawNorm;
  if (searchNorm.length < 2) return null;

  let bestUrl: string | null = null;
  let bestScore = 0;

  for (const entry of entries) {
    let score = 0;
    const candidateForms = [entry.coreNorm, entry.stemNorm, ...entry.aliasesNorm].filter(Boolean);

    if (candidateForms.includes(searchNorm) || candidateForms.includes(rawNorm)) {
      score = 1000;
    } else if (entry.coreTokens.length > 0 && entry.coreTokens.every((et) => searchTokens.includes(et))) {
      score = 900 + entry.coreTokens.length * 10;
    } else {
      // Prefix matching for first 2-3 letters while typing (e.g. "an", "ann", "sa", "sr", "ma", "st", "ta", "th", "am")
      let prefixBest = 0;
      for (const candidate of candidateForms) {
        if (candidate.startsWith(searchNorm)) {
          prefixBest = Math.max(prefixBest, 720 + Math.round((searchNorm.length / candidate.length) * 100));
        } else if (rawNorm.length >= 2 && candidate.startsWith(rawNorm)) {
          prefixBest = Math.max(prefixBest, 700 + Math.round((rawNorm.length / candidate.length) * 100));
        }
      }
      if (prefixBest > 0) {
        score = prefixBest;
      } else {
        // Any distinctive word prefix (handles second words like "punjabi", "sakthi", "arabiya", or "hotel ma")
        let tokenBest = 0;
        for (const st of searchTokens) {
          if (st.length < 2) continue;
          for (const et of entry.allTokens) {
            if (et === st) {
              tokenBest = Math.max(tokenBest, 680);
            } else if (et.startsWith(st)) {
              tokenBest = Math.max(tokenBest, 600 + Math.round((st.length / et.length) * 60));
            }
          }
        }
        if (tokenBest > 0) {
          score = tokenBest;
        } else if (
          searchNorm.length >= 3 &&
          candidateForms.some((candidate) => candidate.includes(searchNorm))
        ) {
          score = 520 + searchNorm.length * 5;
        } else if (searchNorm.length >= 4) {
          // Near-spelling tolerance when filename differs slightly from user typing
          const maxSim = Math.max(
            ...candidateForms.map((c) => diceSimilarity(searchNorm, c)),
            ...entry.coreTokens.map((t) => diceSimilarity(searchNorm, t))
          );
          if (maxSim >= 0.52) {
            score = 400 + Math.round(maxSim * 100);
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestUrl = entry.url;
    }
  }

  return bestScore >= 400 ? bestUrl : null;
}

const MOVIE_POSTER_GALLERY = [
  posterRomance,
  posterTrain,
  posterWarrior,
  posterEspionage,
  posterStarlight,
  posterEpic,
  posterFriends,
  posterVillage,
];

const THEATRE_PHOTO_GALLERY = [
  theatreDuskImg,
  theatreMarqueeImg,
  theatreFoyerImg,
  theatreImaxImg,
  theatreVipLoungeImg,
  theatreReclinersImg,
];

const MOVIE_KEYWORD_RULES: { keywords: string[]; poster: string }[] = [
  { keywords: ['kadhal', 'love', 'romance', 'heart', 'wedding'], poster: posterRomance },
  { keywords: ['train', 'express', 'rail', 'metro'], poster: posterTrain },
  { keywords: ['vrush', 'karma', 'warrior', 'sword', 'king', 'battle'], poster: posterWarrior },
  { keywords: ['operation', 'mole', 'o.m', 'spy', 'agent', 'mission', 'secret'], poster: posterEspionage },
  { keywords: ['tara', 'aakasam', 'aot', 'star', 'space', 'sky', 'galaxy', 'cosmic'], poster: posterStarlight },
  { keywords: ['ramayana', 'epic', 'temple', 'myth', 'legend', 'mahabharat'], poster: posterEpic },
  { keywords: ['scene', 'friends', 'party', 'beach', 'chill'], poster: posterFriends },
  { keywords: ['appa', 'kutty', 'village', 'home', 'family', 'comedy'], poster: posterVillage },
];

const THEATRE_KEYWORD_RULES: { keywords: string[]; photo: string }[] = [
  { keywords: ['multiplex', 'mall', 'square', 'plaza'], photo: theatreMarqueeImg },
  { keywords: ['imax', 'dolby', 'atmos', 'screen', '4k', 'laser'], photo: theatreImaxImg },
  { keywords: ['lounge', 'gold', 'vip', 'recliner', 'luxury'], photo: theatreVipLoungeImg },
  { keywords: ['palace', 'maharaja', 'royal', 'grand', 'foyer'], photo: theatreFoyerImg },
  { keywords: ['sakthi', 'sangeetha', 'lakshmi', 'cinemas'], photo: theatreReclinersImg },
  { keywords: ['aanoor', 'anna', 'theatre', 'theater', 'talkies'], photo: theatreDuskImg },
];

const THEATRE_KEYWORDS = [
  'theatre',
  'theater',
  'multiplex',
  'cinemas',
  'imax',
  'pvr',
  'inox',
  'cinepolis',
  'auditorium',
  'talkies',
];

const MOVIE_KEYWORDS = [
  'movie',
  'movies',
  'film',
  'films',
  'screening',
  'showtime',
  'popcorn',
  'box office',
];

const FOOD_KEYWORDS = [
  'lunch',
  'dinner',
  'breakfast',
  'food',
  'hotel',
  'hotels',
  'restaurant',
  'dining',
  'eatery',
  'cafe',
  'buffet',
  'biryani',
  'pizza',
  'burger',
  'menu',
  'catering',
  'snacks',
  'cuisine',
  'brunch',
  'coffee',
  'tea',
];

const OUTING_KEYWORDS = [
  'trip',
  'resort',
  'picnic',
  'tour',
  'vacation',
  'beach',
  'trek',
  'destination',
  'hill station',
  'outing',
  'getaway',
];

const SPORTS_KEYWORDS = [
  'cricket',
  'badminton',
  'football',
  'sports',
  'tournament',
  'turf',
  'match',
];

function containsAny(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(text) || text.includes(kw);
  });
}

function matchSpecificTheme(text: string): PollContentTheme | null {
  if (containsAny(text, THEATRE_KEYWORDS)) return 'theatre';
  if (containsAny(text, MOVIE_KEYWORDS)) return 'movie';
  if (containsAny(text, FOOD_KEYWORDS)) return 'food';
  if (containsAny(text, SPORTS_KEYWORDS)) return 'sports';
  return null;
}

export function detectPollTheme(poll: PollLikeInput): PollContentTheme {
  const explicitFromMode = selectionModeToTheme(poll.selection_mode);
  if (explicitFromMode) return explicitFromMode;

  const explicitFromCategory = selectionModeToTheme(categoryNameToSelectionMode(poll.category_name));
  if (explicitFromCategory) return explicitFromCategory;

  const titleText = (poll.title || '').toLowerCase();
  const descriptionText = (poll.description || '').toLowerCase();
  const categoryText = (poll.category_name || '').toLowerCase();
  const optionsText = (poll.options || []).map((o) => o.text || '').join(' ').toLowerCase();

  // Fallback for older polls saved before the explicit Poll Options dropdown:
  if (poll.voting_type === 'yes_no') return 'confirmation';

  const titleTheme = matchSpecificTheme(titleText);
  if (titleTheme) return titleTheme;

  const descAndCatTheme = matchSpecificTheme(`${descriptionText} ${categoryText}`);
  if (descAndCatTheme) return descAndCatTheme;

  if (containsAny(`${titleText} ${descriptionText} ${categoryText}`, OUTING_KEYWORDS)) {
    return 'outing';
  }

  const optionsTheme = matchSpecificTheme(optionsText);
  if (optionsTheme) return optionsTheme;
  if (containsAny(optionsText, OUTING_KEYWORDS)) return 'outing';

  return 'general';
}

export function resolveInitialSelectionMode(poll: PollLikeInput): PollSelectionMode {
  const fromMode = poll.selection_mode;
  if (fromMode) return fromMode;

  const fromCat = categoryNameToSelectionMode(poll.category_name);
  if (fromCat) return fromCat;

  const detected = detectPollTheme(poll);
  switch (detected) {
    case 'movie':
      return 'movie_selection';
    case 'theatre':
      return 'theater_selection';
    case 'food':
      return 'hotel_selection';
    case 'confirmation':
    default:
      return 'confirmation_selection';
  }
}

export function isMovieThemedPoll(poll: PollLikeInput): boolean {
  const theme = detectPollTheme(poll);
  return theme === 'movie' || theme === 'theatre';
}

export interface PollThemeMeta {
  theme: PollContentTheme;
  heroImage: string | null;
  heroImageAlt: string;
  badgeLabel: string | null;
}

export function getPollThemeMeta(poll: PollLikeInput): PollThemeMeta {
  const theme = detectPollTheme(poll);
  switch (theme) {
    case 'theatre':
      return {
        theme,
        heroImage: poll.cover_image || THEATRE_HERO_IMAGE,
        heroImageAlt: 'Luxury cinema theatre auditorium',
        badgeLabel: 'Theater Selection',
      };
    case 'movie':
      return {
        theme,
        heroImage: poll.cover_image || MOVIE_HERO_IMAGE,
        heroImageAlt: 'Movie night cinema visuals',
        badgeLabel: 'Cinema Edition',
      };
    case 'food':
      return {
        theme,
        heroImage: poll.cover_image || FOOD_HERO_IMAGE,
        heroImageAlt: 'Hotel and dining selection',
        badgeLabel: 'Hotel Selection',
      };
    case 'confirmation':
      return {
        theme,
        heroImage: poll.cover_image || null,
        heroImageAlt: poll.title || 'Confirmation Poll',
        badgeLabel: 'Confirmation Selection',
      };
    case 'outing':
      return {
        theme,
        heroImage: poll.cover_image || OUTING_HERO_IMAGE,
        heroImageAlt: 'Team outing destination',
        badgeLabel: 'Team Outing',
      };
    case 'sports':
      return {
        theme,
        heroImage: poll.cover_image || null,
        heroImageAlt: 'Sports and tournament poll',
        badgeLabel: 'Sports & Games',
      };
    default:
      return {
        theme: 'general',
        heroImage: poll.cover_image || null,
        heroImageAlt: poll.title || 'Company Poll',
        badgeLabel: null,
      };
  }
}

const MOVIE_CARD_COVERS = [movieHeroImg, theatreMarqueeImg, theatreImaxImg, theatreDuskImg];
const THEATRE_CARD_COVERS = [theatreImaxImg, theatreDuskImg, theatreVipLoungeImg, theatreReclinersImg, theatreFoyerImg];
const FOOD_CARD_COVERS = [foodDinnerImg];
const OUTING_CARD_COVERS = [posterFriends, posterStarlight, posterVillage];
const GENERAL_CARD_COVERS = [theatreFoyerImg, posterStarlight, movieHeroImg, theatreMarqueeImg];

/**
 * Resolve a rich, varied cover thumbnail for poll cards on the employee dashboard.
 * Uses an explicit cover_image when present, otherwise rotates theme-matched assets.
 */
export function getPollCardCoverImage(poll: PollLikeInput, index = 0): string {
  if (poll.cover_image) return poll.cover_image;
  const theme = detectPollTheme(poll);
  const safeIndex = Math.abs(index);
  switch (theme) {
    case 'movie':
      return MOVIE_CARD_COVERS[safeIndex % MOVIE_CARD_COVERS.length];
    case 'theatre':
      return THEATRE_CARD_COVERS[safeIndex % THEATRE_CARD_COVERS.length];
    case 'food':
      return FOOD_CARD_COVERS[safeIndex % FOOD_CARD_COVERS.length];
    case 'outing':
      return OUTING_CARD_COVERS[safeIndex % OUTING_CARD_COVERS.length];
    case 'confirmation':
      return theatreVipLoungeImg;
    case 'sports':
      return posterWarrior;
    default:
      return GENERAL_CARD_COVERS[safeIndex % GENERAL_CARD_COVERS.length];
  }
}

function stableHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface ArtPalette {
  bg1: string;
  bg2: string;
  accent: string;
  glow: string;
  motif: 'check' | 'cross' | 'plate' | 'cup' | 'mountain' | 'beach' | 'trophy' | 'spark' | 'clock' | 'laptop';
}

const GENERAL_PALETTES: ArtPalette[] = [
  { bg1: '#0f224a', bg2: '#1e1b4b', accent: '#38bdf8', glow: '#3b82f6', motif: 'spark' },
  { bg1: '#0f293a', bg2: '#132042', accent: '#34d399', glow: '#10b981', motif: 'spark' },
  { bg1: '#231942', bg2: '#131b3a', accent: '#c084fc', glow: '#8b5cf6', motif: 'spark' },
  { bg1: '#2c1b36', bg2: '#17153b', accent: '#fb7185', glow: '#f43f5e', motif: 'spark' },
  { bg1: '#292112', bg2: '#161b33', accent: '#fbbf24', glow: '#f59e0b', motif: 'spark' },
  { bg1: '#122b3a', bg2: '#0f172a', accent: '#22d3ee', glow: '#06b6d4', motif: 'spark' },
];

function pickArtPalette(optionText: string, theme: PollContentTheme, index: number): ArtPalette {
  const lower = (optionText || '').trim().toLowerCase();

  if (/^(yes|agree|approve|approved|accept|confirm|confirmed|true|in|going|attending|available|ready|sure)\b/.test(lower)) {
    return { bg1: '#064e3b', bg2: '#0f172a', accent: '#34d399', glow: '#10b981', motif: 'check' };
  }
  if (/^(no|disagree|decline|declined|reject|rejected|cancel|false|out|skip|not\b|unable|cannot|can't|won't)\b/.test(lower)) {
    return { bg1: '#4c0519', bg2: '#111827', accent: '#fb7185', glow: '#f43f5e', motif: 'cross' };
  }
  if (theme === 'confirmation' && /^(maybe|unsure|tentative|later|pending)\b/.test(lower)) {
    return { bg1: '#292112', bg2: '#161b33', accent: '#fbbf24', glow: '#f59e0b', motif: 'clock' };
  }
  if (/(coffee|tea|chai|latte|cafe|juice|drink)/.test(lower)) {
    return { bg1: '#3b1f14', bg2: '#1c1210', accent: '#fbbf24', glow: '#d97706', motif: 'cup' };
  }
  if (theme === 'food' || /(pizza|biryani|burger|lunch|dinner|breakfast|buffet|rice|pasta|thali|bbq|grill|food|snack)/.test(lower)) {
    return { bg1: '#3d1d12', bg2: '#1e1326', accent: '#fb923c', glow: '#f97316', motif: 'plate' };
  }
  if (/(beach|island|goa|pondicherry|pondichery|coast|sea|ocean|lake)/.test(lower)) {
    return { bg1: '#0c3547', bg2: '#111c3d', accent: '#38bdf8', glow: '#0ea5e9', motif: 'beach' };
  }
  if (theme === 'outing' || /(ooty|munnar|coorg|hill|mountain|trek|resort|camp|forest|kodaikanal|wayanad|shimla|manali)/.test(lower)) {
    return { bg1: '#0f302d', bg2: '#161b3a', accent: '#34d399', glow: '#14b8a6', motif: 'mountain' };
  }
  if (theme === 'sports' || /(cricket|badminton|football|soccer|tennis|chess|carrom|sports|game|tournament|turf)/.test(lower)) {
    return { bg1: '#143325', bg2: '#0f172a', accent: '#facc15', glow: '#22c55e', motif: 'trophy' };
  }
  if (/(wfh|work from home|remote|hybrid|laptop|tech|ai|cloud|software|dev)/.test(lower)) {
    return { bg1: '#0f2347', bg2: '#1e1b4b', accent: '#60a5fa', glow: '#6366f1', motif: 'laptop' };
  }
  if (/(time|morning|evening|afternoon|night|am|pm|friday|saturday|sunday|monday|hour|week)/.test(lower)) {
    return { bg1: '#1e1b4b', bg2: '#0f172a', accent: '#a78bfa', glow: '#8b5cf6', motif: 'clock' };
  }

  return GENERAL_PALETTES[(stableHash(lower) + index) % GENERAL_PALETTES.length];
}

function renderMotifSvg(motif: ArtPalette['motif'], accent: string): string {
  switch (motif) {
    case 'check':
      return `<circle cx="80" cy="45" r="20" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="2.5"/><path d="M70 45 l7 7 l14 -15" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'cross':
      return `<circle cx="80" cy="45" r="20" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="2.5"/><path d="M72 37 l16 16 M88 37 l-16 16" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="round"/>`;
    case 'plate':
      return `<circle cx="80" cy="46" r="21" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.2"/><circle cx="80" cy="46" r="12" fill="none" stroke="${accent}" stroke-width="1.6" stroke-dasharray="3 3"/><path d="M46 30 v32 M114 30 v18 c0 5 -4 8 -4 8 v6" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'cup':
      return `<rect x="64" y="36" width="28" height="22" rx="6" fill="${accent}" fill-opacity="0.2" stroke="${accent}" stroke-width="2.2"/><path d="M92 40 h5 a4 4 0 0 1 0 9 h-5" fill="none" stroke="${accent}" stroke-width="2.2"/><path d="M72 28 q2 -4 0 -7 M82 28 q2 -4 0 -7" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`;
    case 'mountain':
      return `<circle cx="118" cy="24" r="9" fill="${accent}" fill-opacity="0.75"/><path d="M22 76 L58 34 L82 60 L102 42 L138 76 Z" fill="${accent}" fill-opacity="0.25" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>`;
    case 'beach':
      return `<circle cx="80" cy="36" r="13" fill="${accent}" fill-opacity="0.7"/><path d="M14 58 q22 -7 44 0 t44 0 t44 0" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/><path d="M14 68 q22 -6 44 0 t44 0 t44 0" fill="none" stroke="${accent}" stroke-opacity="0.6" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'trophy':
      return `<path d="M64 26 h32 v16 a16 16 0 0 1 -32 0 z" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="2.2"/><path d="M64 31 h-7 a5 5 0 0 0 0 10 h7 M96 31 h7 a5 5 0 0 1 0 10 h-7 M80 58 v10 M69 68 h22" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'laptop':
      return `<rect x="54" y="28" width="52" height="32" rx="4" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-width="2.2"/><path d="M44 65 h72" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>`;
    case 'clock':
      return `<circle cx="80" cy="45" r="20" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2.2"/><path d="M80 34 v12 l9 5" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    default:
      return `<polygon points="80,22 86,38 103,38 90,48 95,64 80,54 65,64 70,48 57,38 74,38" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>`;
  }
}

/**
 * Generates a deterministic, content-aware 16:9 SVG thumbnail Data URI for any option text.
 */
export function createGeneratedOptionThumbnail(
  optionText: string,
  theme: PollContentTheme,
  index: number
): string {
  const palette = pickArtPalette(optionText, theme, index);
  const label = (optionText || `Option ${index + 1}`)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('')
    .slice(0, 2) || String(index + 1);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${palette.bg1}"/>
        <stop offset="100%" stop-color="${palette.bg2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.38"/>
        <stop offset="100%" stop-color="${palette.glow}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="160" height="90" fill="url(#bg)"/>
    <rect width="160" height="90" fill="url(#glow)"/>
    <circle cx="24" cy="18" r="24" fill="${palette.accent}" fill-opacity="0.08"/>
    <circle cx="142" cy="76" r="28" fill="${palette.accent}" fill-opacity="0.08"/>
    ${renderMotifSvg(palette.motif, palette.accent)}
    <rect x="8" y="62" width="24" height="19" rx="5" fill="#020617" fill-opacity="0.65" stroke="${palette.accent}" stroke-opacity="0.45" stroke-width="1"/>
    <text x="20" y="75" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="10" font-weight="800" fill="#f8fafc">${escapeXml(label)}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Assigns a guaranteed-unique content image per option within any poll.
 * Uses photorealistic theatre/movie galleries when applicable, and rich generated
 * content artwork for all other poll categories.
 */
export function buildOptionFallbackMap(
  theme: PollContentTheme,
  options: Array<Pick<PollOption, 'text'> & { id?: number }>
): Record<string, string> {
  const result: Record<string, string> = {};

  if (theme === 'food') {
    options.forEach((opt, index) => {
      const key = String(opt.id ?? index);
      const storedHotel = matchStoredImageByName(opt.text, STORED_HOTEL_IMAGES);
      result[key] = storedHotel || createGeneratedOptionThumbnail(opt.text, theme, index);
    });
    return result;
  }

  if (theme !== 'theatre' && theme !== 'movie') {
    options.forEach((opt, index) => {
      const key = String(opt.id ?? index);
      result[key] = createGeneratedOptionThumbnail(opt.text, theme, index);
    });
    return result;
  }

  const gallery = theme === 'theatre' ? THEATRE_PHOTO_GALLERY : MOVIE_POSTER_GALLERY;
  const used = new Set<string>();

  options.forEach((opt, index) => {
    const key = String(opt.id ?? index);
    const lower = (opt.text || '').toLowerCase();
    let chosen: string | null = null;

    if (theme === 'theatre') {
      const storedTheater = matchStoredImageByName(opt.text, STORED_THEATER_IMAGES);
      if (storedTheater) {
        chosen = storedTheater;
      } else {
        const rule = THEATRE_KEYWORD_RULES.find((r) =>
          r.keywords.some((kw) => lower.includes(kw))
        );
        if (rule && !used.has(rule.photo)) {
          chosen = rule.photo;
        }
      }
    } else {
      const rule = MOVIE_KEYWORD_RULES.find((r) =>
        r.keywords.some((kw) => lower.includes(kw))
      );
      if (rule && !used.has(rule.poster)) {
        chosen = rule.poster;
      }
    }

    if (!chosen) {
      const start = (stableHash(lower) + index) % gallery.length;
      for (let offset = 0; offset < gallery.length; offset += 1) {
        const candidate = gallery[(start + offset) % gallery.length];
        if (!used.has(candidate)) {
          chosen = candidate;
          break;
        }
      }
      if (!chosen) {
        chosen = gallery[index % gallery.length];
      }
    }

    used.add(chosen);
    result[key] = chosen;
  });

  return result;
}

export function getMoviePosterForOption(optionText: string, index: number): string {
  const lower = (optionText || '').toLowerCase();
  const matched = MOVIE_KEYWORD_RULES.find((rule) =>
    rule.keywords.some((kw) => lower.includes(kw))
  );
  if (matched) return matched.poster;
  return MOVIE_POSTER_GALLERY[(stableHash(lower) + index) % MOVIE_POSTER_GALLERY.length];
}

export function splitAccentedTitle(title: string): { prefix: string | null; highlight: string } {
  const separatorMatch = title.match(/^(.*?\s[-–—:]\s)(.+)$/);
  if (separatorMatch) {
    return { prefix: separatorMatch[1], highlight: separatorMatch[2] };
  }
  return { prefix: null, highlight: title };
}

// ============================================================================
// Live Original Image Lookup (Verified Relevance, Cached in sessionStorage)
// ============================================================================

const LIVE_IMG_CACHE_PREFIX = 'cp_live_img_v5:';

function extractMovieTitleAndYear(optionText: string): { cleanTitle: string; year: string | null } {
  const cleanedPrefix = (optionText || '').trim().replace(/^[A-Z0-9.]{1,5}\s*[-–—]\s*/i, '').trim();
  const match = cleanedPrefix.match(/(?:^|[\s([\-–—])((?:19|20)\d{2})(?:$|[\s)\]\-–—])/);
  if (match) {
    const stripped = `${cleanedPrefix.slice(0, match.index)} ${cleanedPrefix.slice((match.index || 0) + match[0].length)}`
      .trim()
      .replace(/^[\s\-–—:()[\]]+|[\s\-–—:()[\]]+$/g, '')
      .trim();
    if (stripped) {
      return { cleanTitle: stripped, year: match[1] };
    }
  }
  return { cleanTitle: cleanedPrefix, year: null };
}

function normalizeTokens(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function isCandidateRelevant(query: string, candidateTitle: string, theme: PollContentTheme, snippet = ''): boolean {
  const qNorm = query.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cNorm = candidateTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!qNorm || !cNorm) return false;

  const qTokens = normalizeTokens(query);
  const cTokens = normalizeTokens(candidateTitle);
  const significantTokens = qTokens.filter(
    (t) => !['the', 'and', 'for', 'with', 'theatre', 'theater', 'cinema', 'cinemas', 'multiplex', 'movie', 'film'].includes(t)
  );

  if (theme === 'theatre') {
    const contextText = `${candidateTitle} ${snippet}`.toLowerCase();
    const looksLikeTheatre = /cinema|theatre|theater|multiplex|movie hall|screening/.test(contextText);
    if (!looksLikeTheatre) return false;
  }

  if (theme === 'movie') {
    if (significantTokens.length === 0) return cNorm === qNorm;
    const joined = significantTokens.join('');
    const allMatch =
      significantTokens.every((t) => cTokens.includes(t) || cNorm.includes(t)) ||
      cNorm.includes(joined);
    if (!allMatch) return false;
    if (significantTokens.length === 1 && significantTokens[0].length <= 6) {
      const ctx = `${candidateTitle} ${snippet}`.toLowerCase();
      return cNorm === qNorm || (cNorm.startsWith(qNorm) && /film|movie/.test(ctx));
    }
    return true;
  }

  if (significantTokens.length === 0) return cNorm === qNorm;
  return significantTokens.every((t) => cTokens.includes(t) || cNorm.includes(t));
}

async function queryItunesMoviePoster(optionText: string): Promise<string | null> {
  const { cleanTitle, year } = extractMovieTitleAndYear(optionText);
  if (!cleanTitle) return null;
  for (const country of ['IN', 'US']) {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanTitle)}&media=movie&entity=movie&country=${country}&limit=5`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = await res.json();
    const items: any[] = data?.results || [];
    for (const item of items) {
      if (year && !String(item.releaseDate || '').startsWith(year)) continue;
      const title = item.trackName || '';
      if (isCandidateRelevant(cleanTitle, title, 'movie', item.longDescription || '')) {
        const art: string | undefined = item.artworkUrl100;
        if (art) {
          return art.replace('100x100bb', '400x400bb');
        }
      }
    }
  }
  return null;
}

async function queryWikipediaThumbnail(optionText: string, theme: PollContentTheme): Promise<string | null> {
  const { cleanTitle, year } = theme === 'movie'
    ? extractMovieTitleAndYear(optionText)
    : { cleanTitle: optionText, year: null };
  const searchQuery =
    theme === 'movie'
      ? (year ? `${cleanTitle} ${year} film` : `${cleanTitle} film`)
      : theme === 'theatre'
      ? `${cleanTitle} cinema`
      : cleanTitle;
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    searchQuery
  )}&gsrlimit=4&prop=pageimages|extracts&piprop=thumbnail&pilicense=any&exintro=1&explaintext=1&exsentences=3&pithumbsize=420&format=json&origin=*`;

  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {}) as any[];
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

  for (const page of pages) {
    const thumb: string | undefined = page?.thumbnail?.source;
    if (!thumb) continue;
    const title = page.title || '';
    const extract = page.extract || '';
    if (year && !title.includes(year) && !extract.includes(year)) continue;
    if (isCandidateRelevant(cleanTitle, title, theme, extract)) {
      return thumb;
    }
  }
  return null;
}

export async function fetchVerifiedContentImage(
  optionText: string,
  theme: PollContentTheme
): Promise<string | null> {
  const trimmed = (optionText || '').trim();
  if (!trimmed || /^option\s*\d+$/i.test(trimmed)) return null;

  const cacheKey = `${LIVE_IMG_CACHE_PREFIX}${theme}:${trimmed.toLowerCase()}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return cached;
  } catch {
    // Ignore storage access errors
  }

  let found: string | null = null;
  try {
    if (theme === 'movie') {
      found = (await queryItunesMoviePoster(trimmed)) || (await queryWikipediaThumbnail(trimmed, theme));
    } else {
      found = await queryWikipediaThumbnail(trimmed, theme);
    }
  } catch {
    found = null;
  }

  if (found) {
    try {
      sessionStorage.setItem(cacheKey, found);
    } catch {
      // Ignore storage quota errors
    }
  }

  return found;
}

export async function resolveBatchOptionImages(
  optionTexts: string[],
  theme: PollContentTheme,
  title = '',
  description = ''
): Promise<Record<string, string>> {
  const resolved: Record<string, string> = {};
  const uncached: string[] = [];
  const contextHash = stableHash(`${title.trim().toLowerCase()}|${description.trim().toLowerCase()}`);

  for (const raw of optionTexts) {
    const trimmed = (raw || '').trim();
    if (!trimmed || /^option\s*\d+$/i.test(trimmed)) continue;
    const cacheKey = `${LIVE_IMG_CACHE_PREFIX}${theme}:${contextHash}:${trimmed.toLowerCase()}`;
    let hit: string | null = null;
    try {
      hit = sessionStorage.getItem(cacheKey);
    } catch {
      hit = null;
    }
    if (hit) {
      resolved[trimmed] = hit;
    } else if (!uncached.includes(trimmed)) {
      uncached.push(trimmed);
    }
  }

  if (uncached.length === 0) {
    return resolved;
  }

  try {
    const backendImages = await pollApi.resolveImages(theme, uncached, title, description);
    for (const [text, url] of Object.entries(backendImages)) {
      if (url) {
        resolved[text] = url;
        try {
          sessionStorage.setItem(`${LIVE_IMG_CACHE_PREFIX}${theme}:${contextHash}:${text.toLowerCase()}`, url);
        } catch {
          // Ignore storage quota errors
        }
      }
    }
  } catch {
    // Fallback to direct client-side verified lookup if backend resolver is unavailable
    await Promise.all(
      uncached.map(async (text) => {
        const url = await fetchVerifiedContentImage(text, theme);
        if (url) resolved[text] = url;
      })
    );
  }

  return resolved;
}

export function pollResultsToLikeInput(results: PollResults): PollLikeInput {
  return {
    title: results.title,
    description: results.description,
    category_name: results.category_name,
    voting_type: results.voting_type,
    options: results.options,
  };
}

export function isPollObject(obj: Poll | PollResults): obj is Poll {
  return 'description' in obj;
}
