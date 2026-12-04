import json
import re
import threading
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

_CACHE_LOCK = threading.Lock()
_POSITIVE_CACHE: dict[tuple[str, str], str] = {}
_MAX_CACHE_SIZE = 1000

_USER_AGENT = 'CompanyPulsePollingApp/1.0 (+https://github.com/puvinpks003-bot/polling-app)'
_NOISE_TOKENS = {
    'the', 'and', 'for', 'with', 'theatre', 'theater',
    'cinema', 'cinemas', 'multiplex', 'movie', 'film',
}


def _http_get_json(url: str, timeout: float = 2.8) -> dict | list | None:
    try:
        req = urllib.request.Request(
            url,
            headers={
                'User-Agent': _USER_AGENT,
                'Accept': 'application/json',
            },
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return json.loads(resp.read().decode('utf-8'))
    except Exception:
        return None


def _normalize_tokens(text: str) -> list[str]:
    cleaned = re.sub(r'[^a-z0-9\s]', ' ', (text or '').lower())
    return [tok for tok in cleaned.split() if len(tok) >= 2]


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

    if not sig_tokens:
        return c_norm == q_norm

    if not all(t in c_tokens or t in c_norm for t in sig_tokens):
        return False

    if theme == 'movie' and len(sig_tokens) == 1 and len(sig_tokens[0]) <= 6:
        ctx = f"{candidate_title} {snippet}".lower()
        return c_norm == q_norm or (c_norm.startswith(q_norm) and bool(re.search(r'film|movie|feature', ctx)))

    return True


def _resize_amazon_poster(url: str) -> str:
    if 'm.media-amazon.com/images/' in url and '._V1_' in url:
        return re.sub(r'\._V1_.*?\.(jpg|jpeg|png)$', r'._V1_SX360_.\1', url, flags=re.IGNORECASE)
    return url


def _clean_movie_query(option_text: str) -> str:
    # Strip short prefix codes like "O.M - Operation Mole" or "AOT - ..."
    stripped = re.sub(r'^[A-Z0-9.]{1,5}\s*[-–—]\s*', '', option_text.strip(), flags=re.IGNORECASE).strip()
    return stripped or option_text.strip()


def _query_imdb_movie_poster(option_text: str) -> str | None:
    query = _clean_movie_query(option_text)
    if not query:
        return None
    slug = query.lower().strip()
    first_char = slug[0] if slug[0].isalnum() else 'x'
    encoded_slug = urllib.parse.quote(slug, safe='')
    url = f"https://v3.sg.media-imdb.com/suggestion/{first_char}/{encoded_slug}.json"
    data = _http_get_json(url)
    if not isinstance(data, dict):
        return None

    items = data.get('d') or []
    q_norm = re.sub(r'[^a-z0-9]', '', query.lower())

    best_url = None
    best_score = -1

    for idx, item in enumerate(items[:10]):
        imdb_id = str(item.get('id') or '')
        if not imdb_id.startswith('tt'):
            continue
        img_obj = item.get('i') or {}
        img_url = img_obj.get('imageUrl')
        if not img_url:
            continue

        title = str(item.get('l') or '')
        qid = str(item.get('qid') or '').lower()
        q_type = str(item.get('q') or '').lower()
        if qid in ('videogame', 'podcastepisode', 'musicvideo') or 'game' in q_type:
            continue

        if not _is_relevant(query, title, 'movie', f"movie {q_type}"):
            continue

        c_norm = re.sub(r'[^a-z0-9]', '', title.lower())
        score = 0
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


def _query_wikipedia_thumbnail(option_text: str, theme: str) -> str | None:
    query = _clean_movie_query(option_text) if theme == 'movie' else option_text.strip()
    if not query:
        return None

    if theme == 'movie':
        search_term = f"{query} film"
    elif theme == 'theatre':
        search_term = f"{query} cinema"
    else:
        search_term = query

    params = urllib.parse.urlencode({
        'action': 'query',
        'generator': 'search',
        'gsrsearch': search_term,
        'gsrlimit': 4,
        'prop': 'pageimages|extracts',
        'piprop': 'thumbnail',
        'pilicense': 'any',
        'pithumbsize': 420,
        'exintro': 1,
        'explaintext': 1,
        'exsentences': 2,
        'format': 'json',
    })
    url = f"https://en.wikipedia.org/w/api.php?{params}"
    data = _http_get_json(url)
    if not isinstance(data, dict):
        return None

    pages = list(((data.get('query') or {}).get('pages') or {}).values())
    pages.sort(key=lambda p: p.get('index', 99))

    for page in pages:
        thumb = (page.get('thumbnail') or {}).get('source')
        if not thumb:
            continue
        title = str(page.get('title') or '')
        extract = str(page.get('extract') or '')
        if _is_relevant(query, title, theme, extract):
            return thumb

    return None


def _query_itunes_movie_poster(option_text: str) -> str | None:
    query = _clean_movie_query(option_text)
    if not query:
        return None

    for country in ('IN', 'US'):
        params = urllib.parse.urlencode({
            'term': query,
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
            title = str(item.get('trackName') or '')
            desc = str(item.get('longDescription') or '')
            if _is_relevant(query, title, 'movie', desc):
                art = item.get('artworkUrl100')
                if art:
                    return str(art).replace('100x100bb', '400x400bb')
    return None


def resolve_single_option_image(option_text: str, theme: str) -> str | None:
    trimmed = (option_text or '').strip()
    if not trimmed or re.match(r'^option\s*\d+$', trimmed, flags=re.IGNORECASE):
        return None

    cache_key = (theme, trimmed.lower())
    with _CACHE_LOCK:
        if cache_key in _POSITIVE_CACHE:
            return _POSITIVE_CACHE[cache_key]

    resolved = None
    if theme == 'movie':
        resolved = (
            _query_imdb_movie_poster(trimmed)
            or _query_wikipedia_thumbnail(trimmed, theme)
            or _query_itunes_movie_poster(trimmed)
        )
    elif theme in ('theatre', 'food', 'outing', 'sports', 'general'):
        resolved = _query_wikipedia_thumbnail(trimmed, theme)

    if resolved:
        with _CACHE_LOCK:
            if len(_POSITIVE_CACHE) >= _MAX_CACHE_SIZE:
                _POSITIVE_CACHE.clear()
            _POSITIVE_CACHE[cache_key] = resolved

    return resolved


def resolve_option_images_batch(options: list[str], theme: str) -> dict[str, str]:
    clean_options: list[str] = []
    seen = set()
    for opt in options[:20]:
        text = str(opt or '').strip()
        if text and text not in seen:
            seen.add(text)
            clean_options.append(text)

    if not clean_options:
        return {}

    results: dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=min(6, len(clean_options))) as pool:
        future_map = {
            pool.submit(resolve_single_option_image, opt, theme): opt
            for opt in clean_options
        }
        for future, opt in future_map.items():
            try:
                url = future.result(timeout=6.0)
                if url:
                    results[opt] = url
            except Exception:
                pass

    return results
