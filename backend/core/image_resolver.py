import hashlib
import json
import os
import re
import threading
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

_CACHE_LOCK = threading.Lock()
_POSITIVE_CACHE: dict[tuple[str, str, str], str] = {}
_CONTEXT_POOL_CACHE: dict[str, list[str]] = {}
_MAX_CACHE_SIZE = 1000

_USER_AGENT = 'CompanyPulsePollingApp/1.0 (+https://github.com/puvinpks003-bot/polling-app)'
_NOISE_TOKENS = {
    'the', 'and', 'for', 'with', 'theatre', 'theater',
    'cinema', 'cinemas', 'multiplex', 'movie', 'film',
    'hotel', 'restaurant', 'cafe', 'resorts', 'resort',
}
_VALID_IMAGE_MIMES = {'image/jpeg', 'image/jpg', 'image/png', 'image/webp'}


def _http_get_json(url: str, timeout: float = 3.0, headers: dict | None = None) -> dict | list | None:
    try:
        req_headers = {
            'User-Agent': _USER_AGENT,
            'Accept': 'application/json',
        }
        if headers:
            req_headers.update(headers)
        req = urllib.request.Request(url, headers=req_headers)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return json.loads(resp.read().decode('utf-8'))
    except Exception:
        return None


def _http_post_json(url: str, payload: dict, timeout: float = 3.5, headers: dict | None = None) -> dict | None:
    try:
        req_headers = {
            'User-Agent': _USER_AGENT,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        }
        if headers:
            req_headers.update(headers)
        body = json.dumps(payload).encode('utf-8')
        req = urllib.request.Request(url, data=body, headers=req_headers, method='POST')
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status not in (200, 201):
                return None
            return json.loads(resp.read().decode('utf-8'))
    except Exception:
        return None


def _normalize_tokens(text: str) -> list[str]:
    cleaned = re.sub(r'[^a-z0-9\s]', ' ', (text or '').lower())
    return [tok for tok in cleaned.split() if len(tok) >= 2]


def _extract_core_venue_name(option_text: str) -> str:
    trimmed = (option_text or '').strip()
    if re.search(r'\s+[-–—]\s+', trimmed):
        parts = re.split(r'\s+[-–—]\s+', trimmed, maxsplit=1)
        if len(parts[0]) <= 5:
            return parts[1].strip()
        return parts[0].strip()
    if ',' in trimmed:
        return trimmed.split(',', 1)[0].strip()
    return trimmed


def _extract_movie_title_and_year(option_text: str) -> tuple[str, int | None]:
    """
    Extract clean movie title and optional 4-digit release year from strings like:
    'Para sakthi - 1952', 'Parasakthi (1952)', 'O.M - Operation Mole', '2012'.
    """
    text = (option_text or '').strip()
    # Strip short prefix codes like "O.M - Operation Mole"
    text = re.sub(r'^[A-Z0-9.]{1,5}\s*[-–—]\s*', '', text, flags=re.IGNORECASE).strip()

    year_match = re.search(r'(?:^|[\s(\[\-–—])((?:19|20)\d{2})(?:$|[\s)\]\-–—])', text)
    if year_match:
        candidate_year = int(year_match.group(1))
        stripped = (
            text[:year_match.start()] + ' ' + text[year_match.end():]
        ).strip()
        stripped = re.sub(r'^[\s\-–—:()\[\]]+|[\s\-–—:()\[\]]+$', '', stripped).strip()
        # Only treat as a year filter if there is actual movie title text left (so "2012" remains title "2012")
        if stripped:
            return stripped, candidate_year

    return text, None


def _movie_query_variants(clean_title: str) -> list[str]:
    variants = [clean_title]
    # Also try space-collapsed form e.g. "Para sakthi" -> "Parasakthi"
    collapsed = re.sub(r'\s+', '', clean_title)
    if collapsed and collapsed.lower() != clean_title.lower():
        variants.append(collapsed)
    return variants


def _is_relevant(query: str, candidate_title: str, theme: str, snippet: str = '') -> bool:
    q_norm = re.sub(r'[^a-z0-9]', '', (query or '').lower())
    c_norm = re.sub(r'[^a-z0-9]', '', (candidate_title or '').lower())
    if not q_norm or not c_norm:
        return False

    q_tokens = _normalize_tokens(query)
    c_tokens = _normalize_tokens(candidate_title)
    sig_tokens = [t for t in q_tokens if t not in _NOISE_TOKENS]

    if theme == 'theatre':
        ctx = f"{candidate_title} {snippet}".lower()
        if not re.search(r'cinema|theatre|theater|multiplex|movie hall|screening', ctx):
            return False

    if theme == 'food':
        ctx = f"{candidate_title} {snippet}".lower()
        if not re.search(r'restaurant|hotel|food|dining|kitchen|cafe|biryani|grill|cuisine|dish|meal|bakery|eatery', ctx):
            return False

    if not sig_tokens:
        return c_norm == q_norm

    sig_joined = ''.join(sig_tokens)
    tokens_match = all(t in c_tokens or t in c_norm for t in sig_tokens) or (sig_joined in c_norm)
    if not tokens_match:
        return False

    if theme == 'movie' and len(sig_tokens) == 1 and len(sig_tokens[0]) <= 6:
        ctx = f"{candidate_title} {snippet}".lower()
        return c_norm == q_norm or (c_norm.startswith(q_norm) and bool(re.search(r'film|movie|feature', ctx)))

    return True


def _resize_amazon_poster(url: str) -> str:
    if 'm.media-amazon.com/images/' in url and '._V1_' in url:
        return re.sub(r'\._V1_.*?\.(jpg|jpeg|png)$', r'._V1_SX360_.\1', url, flags=re.IGNORECASE)
    return url


def _build_context_phrase(theme: str, title: str = '', description: str = '') -> str:
    combined = f"{title} {description}".lower()
    if theme == 'theatre':
        return 'cinema theatre'
    if theme == 'movie':
        return 'movie film'
    if theme == 'food':
        if 'hotel' in combined and 'restaurant' not in combined:
            return 'hotel restaurant food'
        if 'cafe' in combined or 'coffee' in combined:
            return 'cafe coffee restaurant'
        if 'breakfast' in combined:
            return 'breakfast restaurant food'
        if 'dinner' in combined:
            return 'dinner restaurant food'
        if 'lunch' in combined:
            return 'lunch restaurant food'
        return 'restaurant food'
    if theme == 'outing':
        if 'resort' in combined:
            return 'resort travel'
        if 'beach' in combined:
            return 'beach travel'
        return 'tourist place travel'
    if theme == 'sports':
        if 'cricket' in combined:
            return 'cricket sports'
        if 'badminton' in combined:
            return 'badminton sports'
        return 'sports stadium'
    words = [w for w in _normalize_tokens(combined) if w not in {'team', 'outing', 'choose', 'select', 'poll', 'vote', 'please', 'below', 'for', 'the', 'and', 'with'}]
    return ' '.join(words[:2])


def _query_optional_search_api(option_text: str, theme: str, context_phrase: str) -> str | None:
    if theme == 'movie':
        clean_title, target_year = _extract_movie_title_and_year(option_text)
        query = f"{clean_title} {target_year} movie poster".strip() if target_year else f"{clean_title} movie poster"
    else:
        query = f"{option_text} {context_phrase}".strip()

    serper_key = os.getenv('SERPER_API_KEY', '').strip()
    if serper_key:
        data = _http_post_json(
            'https://google.serper.dev/images',
            {'q': query, 'num': 3},
            headers={'X-API-KEY': serper_key},
        )
        if isinstance(data, dict):
            for item in data.get('images') or []:
                img_url = item.get('imageUrl') or item.get('thumbnailUrl')
                if img_url and str(img_url).startswith('http'):
                    return str(img_url)

    cse_key = os.getenv('GOOGLE_CSE_API_KEY', '').strip()
    cse_cx = os.getenv('GOOGLE_CSE_CX', '').strip()
    if cse_key and cse_cx:
        params = urllib.parse.urlencode({
            'key': cse_key,
            'cx': cse_cx,
            'q': query,
            'searchType': 'image',
            'num': 3,
            'safe': 'active',
        })
        data = _http_get_json(f"https://www.googleapis.com/customsearch/v1?{params}")
        if isinstance(data, dict):
            for item in data.get('items') or []:
                link = item.get('link')
                if link and str(link).startswith('http'):
                    return str(link)

    return None


def _query_imdb_movie_poster(option_text: str) -> str | None:
    clean_title, target_year = _extract_movie_title_and_year(option_text)
    if not clean_title:
        return None

    q_norm = re.sub(r'[^a-z0-9]', '', clean_title.lower())
    best_url = None
    best_score = -1

    for variant in _movie_query_variants(clean_title):
        slug = variant.lower().strip()
        first_char = slug[0] if slug[0].isalnum() else 'x'
        encoded_slug = urllib.parse.quote(slug, safe='')
        url = f"https://v3.sg.media-imdb.com/suggestion/{first_char}/{encoded_slug}.json"
        data = _http_get_json(url)
        if not isinstance(data, dict):
            continue

        items = data.get('d') or []
        for idx, item in enumerate(items[:12]):
            imdb_id = str(item.get('id') or '')
            if not imdb_id.startswith('tt'):
                continue
            img_obj = item.get('i') or {}
            img_url = img_obj.get('imageUrl')
            if not img_url:
                continue

            item_year = item.get('y')
            if target_year is not None:
                # Strictly enforce year match when user specified a release year (e.g., 1952 vs 2026)
                if item_year != target_year:
                    continue

            title = str(item.get('l') or '')
            qid = str(item.get('qid') or '').lower()
            q_type = str(item.get('q') or '').lower()
            if qid in ('videogame', 'podcastepisode', 'musicvideo') or 'game' in q_type:
                continue

            if not _is_relevant(clean_title, title, 'movie', f"movie {q_type}"):
                continue

            c_norm = re.sub(r'[^a-z0-9]', '', title.lower())
            score = 0
            if target_year is not None and item_year == target_year:
                score += 200
            if qid in ('movie', 'tvmovie', 'video') or q_type in ('feature', 'tv movie', 'video'):
                score += 50
            if c_norm == q_norm:
                score += 40
            elif c_norm.startswith(q_norm):
                score += 20
            score += max(0, 10 - idx)

            if score > best_score:
                best_score = score
                best_url = _resize_amazon_poster(img_url)

    return best_url


def _query_wikipedia_thumbnail(option_text: str, theme: str, context_phrase: str = '') -> str | None:
    target_year = None
    if theme == 'movie':
        query, target_year = _extract_movie_title_and_year(option_text)
        variants = _movie_query_variants(query)
    else:
        query = _extract_core_venue_name(option_text)
        variants = [query]

    if not query:
        return None

    for variant in variants:
        if theme == 'movie':
            search_term = f"{variant} {target_year} film" if target_year else f"{variant} film"
        elif theme == 'theatre':
            search_term = f"{variant} cinema"
        elif context_phrase:
            search_term = f"{variant} {context_phrase}"
        else:
            search_term = variant

        params = urllib.parse.urlencode({
            'action': 'query',
            'generator': 'search',
            'gsrsearch': search_term,
            'gsrlimit': 5,
            'prop': 'pageimages|extracts',
            'piprop': 'thumbnail',
            'pilicense': 'any',
            'pithumbsize': 420,
            'exintro': 1,
            'explaintext': 1,
            'exsentences': 3,
            'format': 'json',
        })
        url = f"https://en.wikipedia.org/w/api.php?{params}"
        data = _http_get_json(url)
        if not isinstance(data, dict):
            continue

        pages = list(((data.get('query') or {}).get('pages') or {}).values())
        pages.sort(key=lambda p: p.get('index', 99))

        for page in pages:
            thumb = (page.get('thumbnail') or {}).get('source')
            if not thumb:
                continue
            title = str(page.get('title') or '')
            extract = str(page.get('extract') or '')

            if target_year is not None:
                year_str = str(target_year)
                if year_str not in title and year_str not in extract:
                    continue

            if _is_relevant(query, title, theme, extract):
                return thumb

    return None


def _query_itunes_movie_poster(option_text: str) -> str | None:
    clean_title, target_year = _extract_movie_title_and_year(option_text)
    if not clean_title:
        return None

    for variant in _movie_query_variants(clean_title):
        for country in ('IN', 'US'):
            params = urllib.parse.urlencode({
                'term': variant,
                'media': 'movie',
                'entity': 'movie',
                'country': country,
                'limit': 5,
            })
            url = f"https://itunes.apple.com/search?{params}"
            data = _http_get_json(url)
            if not isinstance(data, dict):
                continue
            for item in data.get('results') or []:
                if target_year is not None:
                    rel = str(item.get('releaseDate') or '')
                    if not rel.startswith(str(target_year)):
                        continue
                title = str(item.get('trackName') or '')
                desc = str(item.get('longDescription') or '')
                if _is_relevant(clean_title, title, 'movie', desc):
                    art = item.get('artworkUrl100')
                    if art:
                        return str(art).replace('100x100bb', '400x400bb')
    return None


def _query_commons_images(search_term: str, limit: int = 8) -> list[tuple[str, str]]:
    params = urllib.parse.urlencode({
        'action': 'query',
        'generator': 'search',
        'gsrnamespace': 6,
        'gsrsearch': search_term,
        'gsrlimit': limit,
        'prop': 'imageinfo',
        'iiprop': 'url|mime',
        'iiurlwidth': 480,
        'format': 'json',
    })
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    data = _http_get_json(url)
    if not isinstance(data, dict):
        return []

    pages = list(((data.get('query') or {}).get('pages') or {}).values())
    pages.sort(key=lambda p: p.get('index', 99))

    out: list[tuple[str, str]] = []
    for page in pages:
        info_list = page.get('imageinfo') or []
        if not info_list:
            continue
        info = info_list[0]
        mime = str(info.get('mime') or '').lower()
        if mime not in _VALID_IMAGE_MIMES:
            continue
        img_url = info.get('thumburl') or info.get('url')
        if not img_url:
            continue
        title = str(page.get('title') or '').replace('File:', '')
        out.append((title, str(img_url)))
    return out


def _query_openverse_images(search_term: str, page_size: int = 10) -> list[tuple[str, str]]:
    params = urllib.parse.urlencode({
        'q': search_term,
        'page_size': page_size,
    })
    url = f"https://api.openverse.org/v1/images/?{params}"
    data = _http_get_json(url)
    if not isinstance(data, dict):
        return []

    out: list[tuple[str, str]] = []
    for item in data.get('results') or []:
        title = str(item.get('title') or '')
        thumb = item.get('thumbnail') or item.get('url')
        if not thumb:
            continue
        out.append((title, str(thumb)))
    return out


def _query_exact_contextual_image(option_text: str, theme: str, context_phrase: str) -> str | None:
    wiki = _query_wikipedia_thumbnail(option_text, theme, context_phrase)
    if wiki:
        return wiki

    core = _extract_core_venue_name(option_text)
    query_term = f"{core} {context_phrase}".strip() if context_phrase else core

    for title, url in _query_commons_images(query_term, limit=5):
        if _is_relevant(core, title, theme, title):
            return url

    for title, url in _query_openverse_images(query_term, page_size=5):
        if _is_relevant(core, title, theme, title):
            return url

    return None


def _build_option_specific_web_query(option_text: str, theme: str, title: str, description: str) -> str:
    lower = (option_text or '').lower()
    ctx = f"{title} {description}".lower()

    if theme == 'food':
        if any(k in lower for k in ('arabi', 'arab', 'shawarma', 'mandi', 'kebab', 'bbq', 'grill')):
            return 'arabian restaurant grilled food'
        if any(k in lower for k in ('biryani', 'briyani', 'mughal', 'hyderabad')):
            return 'biryani indian restaurant food'
        if any(k in lower for k in ('pizza', 'pasta', 'italian')):
            return 'italian restaurant pizza dining'
        if any(k in lower for k in ('cafe', 'coffee', 'tea', 'bakery')):
            return 'cafe coffee restaurant interior'
        if any(k in lower for k in ('veg', 'saravana', 'annapoorna', 'a2b', 'bhavan', 'mess')):
            return 'south indian restaurant meal'
        if 'hotel' in ctx:
            return 'hotel restaurant dining interior'
        return 'restaurant food dining'

    if theme == 'theatre':
        return 'multiplex cinema theater auditorium'
    if theme == 'outing':
        if any(k in lower for k in ('beach', 'goa', 'pondicherry', 'sea')):
            return 'beach coast resort sunset'
        if any(k in lower for k in ('ooty', 'munnar', 'coorg', 'hill', 'kodaikanal', 'wayanad')):
            return 'hill station mountain resort'
        return 'resort vacation travel destination'
    if theme == 'sports':
        if 'cricket' in lower or 'cricket' in ctx:
            return 'cricket stadium pitch'
        if 'badminton' in lower or 'badminton' in ctx:
            return 'badminton court indoor'
        return 'sports stadium turf'

    return _build_context_phrase(theme, title, description)


def _get_online_context_pool(search_query: str) -> list[str]:
    if not search_query:
        return []

    with _CACHE_LOCK:
        if search_query in _CONTEXT_POOL_CACHE:
            return list(_CONTEXT_POOL_CACHE[search_query])

    seen_urls: set[str] = set()
    pool_urls: list[str] = []

    for _title, url in _query_openverse_images(search_query, page_size=12):
        if url not in seen_urls:
            seen_urls.add(url)
            pool_urls.append(url)

    if len(pool_urls) < 6:
        for _title, url in _query_commons_images(search_query, limit=10):
            if url not in seen_urls:
                seen_urls.add(url)
                pool_urls.append(url)

    if pool_urls:
        with _CACHE_LOCK:
            if len(_CONTEXT_POOL_CACHE) > 200:
                _CONTEXT_POOL_CACHE.clear()
            _CONTEXT_POOL_CACHE[search_query] = pool_urls

    return pool_urls


def resolve_single_option_image(
    option_text: str,
    theme: str,
    title: str = '',
    description: str = '',
) -> str | None:
    trimmed = (option_text or '').strip()
    if not trimmed or re.match(r'^option\s*\d+$', trimmed, flags=re.IGNORECASE):
        return None

    context_phrase = _build_context_phrase(theme, title, description)
    cache_key = (theme, context_phrase, trimmed.lower())
    with _CACHE_LOCK:
        if cache_key in _POSITIVE_CACHE:
            return _POSITIVE_CACHE[cache_key]

    resolved = _query_optional_search_api(trimmed, theme, context_phrase)

    if not resolved:
        if theme == 'movie':
            # When a year is provided (e.g. "Para sakthi - 1952"), check Wikipedia & IMDb year-filtered results
            resolved = (
                _query_imdb_movie_poster(trimmed)
                or _query_wikipedia_thumbnail(trimmed, theme)
                or _query_itunes_movie_poster(trimmed)
            )
        else:
            resolved = _query_exact_contextual_image(trimmed, theme, context_phrase)

    if resolved:
        with _CACHE_LOCK:
            if len(_POSITIVE_CACHE) >= _MAX_CACHE_SIZE:
                _POSITIVE_CACHE.clear()
            _POSITIVE_CACHE[cache_key] = resolved

    return resolved


def resolve_option_images_batch(
    options: list[str],
    theme: str,
    title: str = '',
    description: str = '',
) -> dict[str, str]:
    clean_options: list[str] = []
    seen = set()
    for opt in options[:20]:
        text = str(opt or '').strip()
        if text and text not in seen and not re.match(r'^option\s*\d+$', text, flags=re.IGNORECASE):
            seen.add(text)
            clean_options.append(text)

    if not clean_options:
        return {}

    context_phrase = _build_context_phrase(theme, title, description)
    results: dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(clean_options))) as pool:
        future_map = {
            pool.submit(resolve_single_option_image, opt, theme, title, description): opt
            for opt in clean_options
        }
        for future, opt in future_map.items():
            try:
                url = future.result(timeout=6.0)
                if url:
                    results[opt] = url
            except Exception:
                pass

    if theme in ('theatre', 'food', 'outing', 'sports'):
        missing = [opt for opt in clean_options if opt not in results]
        if missing:
            used = set(results.values())
            for idx, opt in enumerate(missing):
                web_query = _build_option_specific_web_query(opt, theme, title, description)
                pool_urls = _get_online_context_pool(web_query)
                if not pool_urls and context_phrase:
                    pool_urls = _get_online_context_pool(context_phrase)
                if not pool_urls:
                    continue

                digest = int(hashlib.md5(opt.lower().encode('utf-8')).hexdigest(), 16)
                start = (digest + idx) % len(pool_urls)
                chosen = None
                for offset in range(len(pool_urls)):
                    cand = pool_urls[(start + offset) % len(pool_urls)]
                    if cand not in used:
                        chosen = cand
                        break
                if not chosen:
                    chosen = pool_urls[start]
                used.add(chosen)
                results[opt] = chosen
                with _CACHE_LOCK:
                    if len(_POSITIVE_CACHE) >= _MAX_CACHE_SIZE:
                        _POSITIVE_CACHE.clear()
                    _POSITIVE_CACHE[(theme, context_phrase, opt.lower())] = chosen

    return results
