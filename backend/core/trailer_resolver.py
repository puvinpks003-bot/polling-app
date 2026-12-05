import json
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request

from .image_resolver import (
    _extract_movie_title_and_year,
    _http_get_json,
    _http_post_json,
    _movie_query_variants,
    _normalize_tokens,
)

_TRAILER_CACHE_LOCK = threading.Lock()
_TRAILER_CACHE: dict[str, dict] = {}
_MAX_TRAILER_CACHE = 500

_BROWSER_UA = (
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
    'AppleWebKit/537.36 (KHTML, like Gecko) '
    'Chrome/124.0.0.0 Safari/537.36'
)

_NEGATIVE_TITLE_RE = re.compile(
    r'\b(review|public review|reaction|reactions|explained|ending explained|'
    r'roast|troll|breakdown|box office|collection|interview|press meet|'
    r'audio launch|trailer launch|trailer from|trailer announcement|success meet|'
    r'full movie|climax|deleted scene|lyric|lyrical|video song|audio song|'
    r'jukebox|making|behind the scenes|bts|spoof|parody|fan made|fanmade|'
    r'fan dub|fandub|unofficial|concept trailer|ai trailer|ai dubbed|'
    r'whatsapp status|ringtone)\b',
    re.IGNORECASE,
)

_TAMIL_RE = re.compile(
    r'(\btamil\b|[\u0B80-\u0BFF]|'
    r'\b(saregama tamil|think music india|sony music south|sun tv|sun pictures|aha tamil|'
    r'lyca|red giant|wunderbar|raaj kamal|2d entertainment|seven screen|'
    r'ags entertainment|prince pictures|kalaippuli|vijay television|star vijay)\b)',
    re.IGNORECASE,
)

_OTHER_LANGUAGE_RE = re.compile(
    r'\b(telugu|hindi|malayalam|kannada|bengali|marathi|punjabi|bhojpuri|'
    r'gujarati|odia|spanish|french|german|korean|japanese|chinese)\b',
    re.IGNORECASE,
)

_OFFICIAL_CHANNEL_RE = re.compile(
    r'\b(think music|saregama|sony music|sun tv|sun pictures|divo music|'
    r'muzik247|trendmusic|aditya music|anand audio|lahari music|mango music|'
    r'junglee music|tips official|tips industries|t-series|zee music|zee studios|zee5|'
    r'lyca productions|red giant|ags entertainment|wunderbar films|raaj kamal|'
    r'2d entertainment|seven screen|prince pictures|kalaippuli|v creations|'
    r'thenandal|studio green|dream warrior|kjr studios|vels film|trident arts|'
    r'sathya jyothi|madras talkies|stone bench|neelam productions|applause entertainment|'
    r'mythri movie makers|hombale films|geetha arts|vyjayanthi movies|sithara entertainments|'
    r'haarika|aashirvad cinemas|wayfarer films|mammootty kampany|prithviraj productions|'
    r'yash raj|yrf|dharma productions|red chillies|excel entertainment|maddock films|'
    r'viacom18|jio studios|rajshri|eros now|'
    r'netflix|prime video|amazon prime|disney|hotstar|jiohotstar|sony liv|aha|'
    r'hoichoi|apple tv|hbo|max|warner bros|universal pictures|paramount pictures|'
    r'marvel entertainment|indiamarvel|20th century|fox star|columbia pictures|'
    r'sony pictures|lionsgate|a24|blumhouse|dreamworks|pixar|'
    r'star vijay|vijay television|colors tamil|kalaignar tv)\b',
    re.IGNORECASE,
)

_CHANNEL_SPOOF_RE = re.compile(
    r'(•|\b\d+(?:\.\d+)?\s*[kmb]?\s+views?\b|\b\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+ago\b)',
    re.IGNORECASE,
)

_UNOFFICIAL_CHANNEL_RE = re.compile(
    r'\b(edits?|fan\s*club|fans?|status|trolls?|roast|updates?|talkies|'
    r'reviews?|craft|memes?|clips?\s*hub|whatsapp|reaction|explained|fdfs|'
    r'cinema\s*updates?|movie\s*hub|trailer\s*hub|cinemas)\b',
    re.IGNORECASE,
)


def _parse_duration_seconds(duration_text: str) -> int | None:
    text = (duration_text or '').strip()
    if not text or ':' not in text:
        return None
    parts = text.split(':')
    try:
        nums = [int(p) for p in parts]
    except ValueError:
        return None
    if len(nums) == 2:
        return nums[0] * 60 + nums[1]
    if len(nums) == 3:
        return nums[0] * 3600 + nums[1] * 60 + nums[2]
    return None


def _is_valid_video_id(video_id: str | None) -> bool:
    return bool(video_id and re.match(r'^[A-Za-z0-9_-]{11}$', str(video_id)))


def _extract_yt_search_renderers(data: dict) -> list[dict]:
    sections = (
        data.get('contents', {})
        .get('twoColumnSearchResultsRenderer', {})
        .get('primaryContents', {})
        .get('sectionListRenderer', {})
        .get('contents', [])
    )
    items: list[dict] = []
    for section in sections:
        section_contents = (section.get('itemSectionRenderer') or {}).get('contents') or []
        for entry in section_contents:
            renderer = entry.get('videoRenderer')
            if isinstance(renderer, dict) and _is_valid_video_id(renderer.get('videoId')):
                items.append(renderer)
    return items


def _renderer_to_candidate(renderer: dict) -> dict:
    video_id = str(renderer.get('videoId') or '').strip()
    title_runs = (renderer.get('title') or {}).get('runs') or []
    title = ''.join(str(r.get('text') or '') for r in title_runs).strip()
    if not title:
        title = str((renderer.get('title') or {}).get('simpleText') or '').strip()

    owner_runs = (renderer.get('ownerText') or {}).get('runs') or []
    channel = ''.join(str(r.get('text') or '') for r in owner_runs).strip()

    duration = str((renderer.get('lengthText') or {}).get('simpleText') or '').strip()

    badges = renderer.get('ownerBadges') or []
    is_verified = any(
        'VERIFIED' in str((b.get('metadataBadgeRenderer') or {}).get('style') or '').upper()
        for b in badges
        if isinstance(b, dict)
    )

    return {
        'video_id': video_id,
        'title': title,
        'channel': channel,
        'duration': duration,
        'is_verified': is_verified,
    }


def _fetch_youtube_html_candidates(query: str) -> list[dict]:
    url = 'https://www.youtube.com/results?search_query=' + urllib.parse.quote(query)
    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': _BROWSER_UA,
            'Accept-Language': 'en-US,en;q=0.9',
            'Cookie': 'CONSENT=YES+cb; SOCS=CAI',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=6.0) as resp:
            if resp.status != 200:
                return []
            html = resp.read().decode('utf-8', errors='ignore')
    except Exception:
        return []

    idx = html.find('var ytInitialData = ')
    if idx < 0:
        idx = html.find('window["ytInitialData"] = ')
    if idx < 0:
        return []

    start = html.find('{', idx)
    if start < 0:
        return []

    try:
        data, _ = json.JSONDecoder().raw_decode(html, start)
    except Exception:
        return []

    return [_renderer_to_candidate(r) for r in _extract_yt_search_renderers(data)[:12]]


def _fetch_youtube_innertube_candidates(query: str) -> list[dict]:
    payload = {
        'context': {
            'client': {
                'clientName': 'WEB',
                'clientVersion': '2.20240501.00.00',
                'hl': 'en',
                'gl': 'IN',
            }
        },
        'query': query,
    }
    data = _http_post_json(
        'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
        payload,
        timeout=5.0,
        headers={'User-Agent': _BROWSER_UA, 'Origin': 'https://www.youtube.com'},
    )
    if not isinstance(data, dict):
        return []
    return [_renderer_to_candidate(r) for r in _extract_yt_search_renderers(data)[:12]]


def _fetch_youtube_api_candidates(query: str) -> list[dict]:
    api_key = os.getenv('YOUTUBE_API_KEY', '').strip()
    if not api_key:
        return []
    params = urllib.parse.urlencode({
        'part': 'snippet',
        'q': query,
        'type': 'video',
        'videoEmbeddable': 'true',
        'maxResults': 8,
        'key': api_key,
    })
    data = _http_get_json(f'https://www.googleapis.com/youtube/v3/search?{params}', timeout=4.0)
    if not isinstance(data, dict):
        return []

    out: list[dict] = []
    for item in data.get('items') or []:
        vid = (item.get('id') or {}).get('videoId')
        snippet = item.get('snippet') or {}
        if _is_valid_video_id(vid):
            out.append({
                'video_id': str(vid),
                'title': str(snippet.get('title') or ''),
                'channel': str(snippet.get('channelTitle') or ''),
                'duration': '',
                'is_verified': False,
            })
    return out


def _fetch_serper_youtube_candidates(query: str) -> list[dict]:
    serper_key = os.getenv('SERPER_API_KEY', '').strip()
    if not serper_key:
        return []
    data = _http_post_json(
        'https://google.serper.dev/videos',
        {'q': query, 'num': 6},
        timeout=4.0,
        headers={'X-API-KEY': serper_key},
    )
    if not isinstance(data, dict):
        return []

    out: list[dict] = []
    for item in data.get('videos') or []:
        link = str(item.get('link') or '')
        m = re.search(r'(?:youtube\.com/watch\?v=|youtu\.be/)([A-Za-z0-9_-]{11})', link)
        if not m:
            continue
        out.append({
            'video_id': m.group(1),
            'title': str(item.get('title') or ''),
            'channel': str(item.get('channel') or ''),
            'duration': str(item.get('duration') or ''),
            'is_verified': False,
        })
    return out


def _normalize_trailer_tokens(text: str) -> list[str]:
    # Collapse dotted initials like "O.M" or "K.G.F" -> "om", "kgf" before tokenizing
    collapsed_dots = re.sub(r'\b([a-z0-9])\.(?=[a-z0-9]\b)', r'\1', (text or '').lower())
    cleaned = re.sub(r'[^a-z0-9\s]', ' ', collapsed_dots)
    return [tok for tok in cleaned.split() if len(tok) >= 2]


def _extract_title_aliases(raw_movie_name: str, clean_title: str) -> list[str]:
    aliases: list[str] = []
    trimmed = (raw_movie_name or '').strip()

    prefix_match = re.match(r'^([A-Za-z0-9.]{2,6})\s*[-–—]\s*', trimmed)
    if prefix_match:
        prefix_norm = re.sub(r'[^a-z0-9]', '', prefix_match.group(1).lower())
        if len(prefix_norm) >= 2 and prefix_norm not in aliases:
            aliases.append(prefix_norm)

    words = [w for w in _normalize_trailer_tokens(clean_title) if w]
    if len(words) >= 3:
        acronym = ''.join(w[0] for w in words)
        if len(acronym) >= 3 and acronym not in aliases:
            aliases.append(acronym)

    return aliases


def _score_trailer_candidate(
    clean_title: str,
    target_year: int | None,
    candidate: dict,
    rank_idx: int,
    aliases: list[str] | None = None,
) -> int:
    video_title = str(candidate.get('title') or '')
    channel = str(candidate.get('channel') or '')
    duration_text = str(candidate.get('duration') or '')

    if not video_title or not _is_valid_video_id(candidate.get('video_id')):
        return -1

    q_norm = re.sub(r'[^a-z0-9]', '', clean_title.lower())
    v_norm = re.sub(r'[^a-z0-9]', '', video_title.lower())
    q_tokens = _normalize_trailer_tokens(clean_title)
    v_tokens = _normalize_trailer_tokens(video_title)

    if q_tokens:
        sig_joined = ''.join(q_tokens)
        if len(q_tokens) == 1 and len(q_tokens[0]) <= 6:
            matches_clean_title = q_tokens[0] in v_tokens
        else:
            matches_clean_title = all(t in v_tokens or t in v_norm for t in q_tokens) or (sig_joined in v_norm)
    else:
        matches_clean_title = bool(q_norm and q_norm in v_norm)

    matches_alias = bool(aliases and any(alias in v_tokens for alias in aliases))

    if not matches_clean_title and not matches_alias:
        return -1

    if _NEGATIVE_TITLE_RE.search(video_title):
        return -1

    # Enforce year consistency if admin specified a release year (e.g. "Para sakthi - 1952")
    if target_year is not None:
        years_in_title = [int(y) for y in re.findall(r'\b((?:19|20)\d{2})\b', video_title)]
        if years_in_title and target_year not in years_in_title:
            return -1

    duration_sec = _parse_duration_seconds(duration_text)
    if duration_sec is not None:
        if duration_sec > 480 or duration_sec < 15:
            return -1

    lower_title = video_title.lower()
    score = 0

    if 'official trailer' in lower_title or re.search(r'\bofficial\b.{0,24}\btrailer\b', lower_title):
        score += 120
    elif 'theatrical trailer' in lower_title:
        score += 105
    elif 'trailer' in lower_title:
        score += 75
    elif 'official teaser' in lower_title:
        score += 45
    elif 'teaser' in lower_title or 'glimpse' in lower_title or 'first look' in lower_title:
        score += 25
    else:
        # Don't return random clips that don't mention trailer/teaser
        return -1

    if _CHANNEL_SPOOF_RE.search(channel):
        return -1

    is_named_official_studio = bool(_OFFICIAL_CHANNEL_RE.search(channel))
    is_verified_badge = bool(candidate.get('is_verified'))
    is_collaborator_upload = ' and ' in channel.lower()

    # Strictly block unofficial / fan / review / edit creators
    if not is_named_official_studio and _UNOFFICIAL_CHANNEL_RE.search(channel):
        return -1

    # Single-owner channels MUST carry YouTube's official verification badge;
    # YouTube omits ownerBadges only on multi-channel collaborator uploads,
    # where we require a named official studio/label/OTT channel.
    if not is_verified_badge and not (is_collaborator_upload and is_named_official_studio):
        return -1

    if is_named_official_studio:
        score += 120

    if is_verified_badge or (is_collaborator_upload and is_named_official_studio):
        score += 60

    if target_year is not None and str(target_year) in video_title:
        score += 40

    # Avoid matching sequels (e.g. "Jailer 2") when user asked for the original title ("Jailer")
    sequel_re = re.compile(r'\b(2|3|4|ii|iii|iv|part\s*2|part\s*3)\b', re.IGNORECASE)
    if not sequel_re.search(clean_title) and sequel_re.search(video_title):
        score = max(1, score - 120)

    if duration_sec is not None and 40 <= duration_sec <= 260:
        score += 20

    # Slight preference for exact full movie title match and boundary at start
    if matches_clean_title:
        score += 20
    if v_norm.startswith(q_norm):
        score += 15

    # First-choice language priority: Tamil > neutral > explicit non-Tamil language
    lang_text = f'{video_title} {channel}'
    if _TAMIL_RE.search(lang_text):
        score += 90
    elif _OTHER_LANGUAGE_RE.search(lang_text):
        score = max(1, score - 80)

    score += max(0, 15 - rank_idx * 2)
    return score


def _is_tamil_candidate(candidate: dict) -> bool:
    lang_text = f"{candidate.get('title') or ''} {candidate.get('channel') or ''}"
    return bool(_TAMIL_RE.search(lang_text))


def _collect_candidates_for_queries(queries: list[str]) -> list[dict]:
    if not queries:
        return []
    raw_candidates: list[dict] = []
    seen_ids: set[str] = set()

    def add_candidates(items: list[dict]) -> None:
        for item in items:
            vid = item.get('video_id')
            if vid and vid not in seen_ids:
                seen_ids.add(vid)
                raw_candidates.append(item)

    primary_query = queries[0]
    add_candidates(_fetch_youtube_api_candidates(primary_query))

    if not raw_candidates:
        for q in queries:
            add_candidates(_fetch_youtube_html_candidates(q))
            if raw_candidates:
                break

    if not raw_candidates:
        add_candidates(_fetch_youtube_innertube_candidates(primary_query))

    if not raw_candidates:
        add_candidates(_fetch_serper_youtube_candidates(primary_query))

    return raw_candidates


def _pick_best_embeddable(
    clean_title: str,
    target_year: int | None,
    candidates: list[dict],
    aliases: list[str] | None = None,
) -> tuple[int, dict] | None:
    scored: list[tuple[int, dict]] = []
    for idx, cand in enumerate(candidates):
        score = _score_trailer_candidate(clean_title, target_year, cand, idx, aliases=aliases)
        if score >= 0:
            scored.append((score, cand))

    scored.sort(key=lambda pair: pair[0], reverse=True)

    for score, cand in scored[:4]:
        if _is_youtube_embeddable(cand['video_id']):
            return score, cand
    return None


def _is_youtube_embeddable(video_id: str) -> bool:
    oembed_url = (
        'https://www.youtube.com/oembed?url='
        + urllib.parse.quote(f'https://www.youtube.com/watch?v={video_id}', safe='')
        + '&format=json'
    )
    req = urllib.request.Request(oembed_url, headers={'User-Agent': _BROWSER_UA})
    try:
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            return resp.status == 200
    except urllib.error.HTTPError as exc:
        # 401/403 means embedding disabled by owner; 404/400 means unavailable video
        if exc.code in (400, 401, 403, 404):
            return False
        return True
    except Exception:
        # If oEmbed check itself is unreachable, don't discard a valid search result
        return True


def _build_trailer_payload(movie_name: str, candidate: dict | None, search_query: str) -> dict:
    search_url = 'https://www.youtube.com/results?search_query=' + urllib.parse.quote(search_query)
    if not candidate:
        return {
            'movie': movie_name,
            'video_id': None,
            'title': None,
            'channel': None,
            'duration': None,
            'is_verified': False,
            'embed_url': None,
            'watch_url': None,
            'search_url': search_url,
        }

    vid = candidate['video_id']
    channel = candidate.get('channel') or ''
    is_collab_official = ' and ' in channel.lower() and bool(_OFFICIAL_CHANNEL_RE.search(channel))
    return {
        'movie': movie_name,
        'video_id': vid,
        'title': candidate.get('title') or movie_name,
        'channel': channel,
        'duration': candidate.get('duration') or '',
        'is_verified': bool(candidate.get('is_verified') or is_collab_official),
        'embed_url': f'https://www.youtube.com/embed/{vid}?autoplay=1&rel=0&modestbranding=1',
        'watch_url': f'https://www.youtube.com/watch?v={vid}',
        'search_url': search_url,
    }


def resolve_movie_trailer(movie_name: str) -> dict:
    trimmed = (movie_name or '').strip()
    if not trimmed or re.match(r'^option\s*\d+$', trimmed, flags=re.IGNORECASE):
        return _build_trailer_payload(trimmed, None, 'movie official trailer')

    clean_title, target_year = _extract_movie_title_and_year(trimmed)
    if not clean_title:
        return _build_trailer_payload(trimmed, None, f'{trimmed} official trailer')

    aliases = _extract_title_aliases(trimmed, clean_title)

    tamil_query = (
        f'{clean_title} {target_year} official tamil trailer'
        if target_year
        else f'{clean_title} official tamil trailer'
    )
    fallback_query = (
        f'{clean_title} {target_year} official trailer'
        if target_year
        else f'{clean_title} movie official trailer'
    )
    cache_key = f'v5:ta:{trimmed.lower()}'
    with _TRAILER_CACHE_LOCK:
        if cache_key in _TRAILER_CACHE:
            return dict(_TRAILER_CACHE[cache_key])

    tamil_queries = [tamil_query]
    for variant in _movie_query_variants(clean_title):
        q = f'{variant} {target_year} tamil trailer' if target_year else f'{variant} tamil trailer'
        if q not in tamil_queries:
            tamil_queries.append(q)

    fallback_queries = [fallback_query]
    for variant in _movie_query_variants(clean_title):
        q = f'{variant} {target_year} trailer' if target_year else f'{variant} official trailer'
        if q not in fallback_queries:
            fallback_queries.append(q)

    # Stage 1: Try Tamil official trailer first
    tamil_candidates = _collect_candidates_for_queries(tamil_queries)
    tamil_pick = _pick_best_embeddable(clean_title, target_year, tamil_candidates, aliases=aliases)

    chosen: dict | None = None
    active_search_query = tamil_query

    if tamil_pick and _is_tamil_candidate(tamil_pick[1]) and tamil_pick[0] >= 120:
        chosen = tamil_pick[1]
    else:
        # Stage 2: Fall back to general / another language if no confirmed Tamil trailer
        fallback_candidates = _collect_candidates_for_queries(fallback_queries)
        merged: list[dict] = []
        seen_ids: set[str] = set()
        for item in tamil_candidates + fallback_candidates:
            vid = item.get('video_id')
            if vid and vid not in seen_ids:
                seen_ids.add(vid)
                merged.append(item)

        best_pick = _pick_best_embeddable(clean_title, target_year, merged, aliases=aliases)
        if best_pick:
            chosen = best_pick[1]
            if not _is_tamil_candidate(chosen):
                active_search_query = fallback_query
        else:
            active_search_query = fallback_query

    payload = _build_trailer_payload(trimmed, chosen, active_search_query)
    if payload.get('video_id'):
        with _TRAILER_CACHE_LOCK:
            if len(_TRAILER_CACHE) >= _MAX_TRAILER_CACHE:
                _TRAILER_CACHE.clear()
            _TRAILER_CACHE[cache_key] = payload

    return payload
