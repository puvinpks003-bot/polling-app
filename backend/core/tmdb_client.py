import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

TMDB_HOSTS = ('api.tmdb.org', 'api.themoviedb.org')
TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500'

LANGUAGE_NAMES = {
    'ta': 'Tamil',
    'en': 'English',
    'hi': 'Hindi',
    'te': 'Telugu',
    'ml': 'Malayalam',
    'kn': 'Kannada',
    'bn': 'Bengali',
    'mr': 'Marathi',
    'pa': 'Punjabi',
    'gu': 'Gujarati',
    'ja': 'Japanese',
    'ko': 'Korean',
    'fr': 'French',
    'es': 'Spanish',
}

GENRE_CACHE: dict[int, str] = {}


def is_tmdb_configured() -> bool:
    return bool(
        (os.getenv('TMDB_READ_ACCESS_TOKEN') or '').strip()
        or (os.getenv('TMDB_API_KEY') or '').strip()
    )


def _normalize_title_key(title: str) -> str:
    return re.sub(r'[^a-z0-9]+', '', (title or '').lower())


def _format_votes(vote_count: int | None) -> str:
    if not vote_count or vote_count <= 0:
        return ''
    if vote_count >= 1_000_000:
        return f'{vote_count / 1_000_000:.1f}M+'
    if vote_count >= 1_000:
        return f'{vote_count / 1_000:.1f}K+'
    return str(vote_count)


def _format_rating(vote_average: float | None, vote_count: int | None) -> str:
    if not vote_average or vote_average <= 0 or not vote_count:
        return ''
    rounded = round(float(vote_average), 1)
    if rounded == int(rounded):
        return f'{int(rounded)}/10'
    return f'{rounded}/10'


def _format_runtime(minutes: int | None) -> str:
    if not minutes or minutes <= 0:
        return ''
    hours = minutes // 60
    mins = minutes % 60
    if hours and mins:
        return f'{hours}h {mins}m'
    if hours:
        return f'{hours}h'
    return f'{mins}m'


def _tmdb_get_json(path: str, params: dict | None = None, timeout: float = 8.0) -> dict:
    token = (os.getenv('TMDB_READ_ACCESS_TOKEN') or '').strip()
    api_key = (os.getenv('TMDB_API_KEY') or '').strip()
    if not token and not api_key:
        raise RuntimeError('TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN is not configured.')

    query_params = dict(params or {})
    headers = {
        'Accept': 'application/json',
        'User-Agent': 'SG-ONE-Polling-Console/1.0',
    }
    if token:
        headers['Authorization'] = f'Bearer {token}'
    elif api_key:
        query_params['api_key'] = api_key

    qs = urllib.parse.urlencode(query_params)
    last_err: Exception | None = None

    for attempt, host in enumerate(('api.tmdb.org', 'api.themoviedb.org', 'api.tmdb.org')):
        url = f'https://{host}/3/{path}' + (f'?{qs}' if qs else '')
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode('utf-8'))
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403, 404):
                raise RuntimeError(f'TMDB API error ({exc.code}).') from exc
            last_err = exc
        except Exception as exc:
            last_err = exc
        if attempt < 2:
            time.sleep(0.35)

    raise RuntimeError(f'Could not reach TMDB API: {last_err}')


def _get_genre_map() -> dict[int, str]:
    global GENRE_CACHE
    if GENRE_CACHE:
        return GENRE_CACHE
    try:
        data = _tmdb_get_json('genre/movie/list', {'language': 'en-US'})
        mapping = {
            int(g['id']): str(g['name'])
            for g in data.get('genres') or []
            if g.get('id') and g.get('name')
        }
        if mapping:
            GENRE_CACHE = mapping
    except Exception:
        pass
    return GENRE_CACHE


def _fetch_movie_runtime(tmdb_id: int) -> str:
    try:
        detail = _tmdb_get_json(f'movie/{tmdb_id}', {'language': 'en-US'}, timeout=6.0)
        return _format_runtime(detail.get('runtime'))
    except Exception:
        return ''


def fetch_now_playing_india(limit: int = 18) -> list[dict]:
    """
    Fetches live Now Playing movies in India from TMDB, combining:
    - Recent Tamil theatrical releases in India (prioritized for Erode)
    - General India Now Playing movies (Tamil/Hindi/English/Malayalam/Telugu)
    """
    today = date.today()
    window_start = (today - timedelta(days=55)).isoformat()
    window_end = (today + timedelta(days=7)).isoformat()

    genre_map = _get_genre_map()

    combined: list[dict] = []
    seen_ids: set[int] = set()

    # 1. Recent Tamil theatrical releases (highest priority for Erode)
    try:
        ta_data = _tmdb_get_json(
            'discover/movie',
            {
                'with_original_language': 'ta',
                'region': 'IN',
                'primary_release_date.gte': window_start,
                'primary_release_date.lte': window_end,
                'sort_by': 'popularity.desc',
                'page': 1,
            },
        )
        for item in ta_data.get('results') or []:
            tid = item.get('id')
            if tid and tid not in seen_ids and item.get('title') and item.get('poster_path'):
                seen_ids.add(tid)
                combined.append(item)
    except Exception:
        pass

    # 2. General Now Playing across India
    in_data = _tmdb_get_json('movie/now_playing', {'region': 'IN', 'page': 1})
    for item in in_data.get('results') or []:
        tid = item.get('id')
        orig_lang = str(item.get('original_language') or '').lower()
        if orig_lang not in {'ta', 'en', 'hi', 'te', 'ml', 'kn'}:
            continue
        if tid and tid not in seen_ids and item.get('title') and item.get('poster_path'):
            seen_ids.add(tid)
            combined.append(item)

    selected = combined[:limit]

    # Fetch runtimes concurrently (best effort)
    runtime_map: dict[int, str] = {}
    if selected:
        with ThreadPoolExecutor(max_workers=5) as pool:
            futs = {pool.submit(_fetch_movie_runtime, int(m['id'])): int(m['id']) for m in selected}
            for fut, tid in futs.items():
                try:
                    rt = fut.result(timeout=7.0)
                    if rt:
                        runtime_map[tid] = rt
                except Exception:
                    pass

    out: list[dict] = []
    for item in selected:
        tid = int(item['id'])
        title = str(item.get('title') or '').strip()
        lang_code = str(item.get('original_language') or 'ta').lower()
        lang_name = LANGUAGE_NAMES.get(lang_code, 'Tamil')
        genres = ', '.join(
            genre_map[gid]
            for gid in (item.get('genre_ids') or [])[:3]
            if gid in genre_map
        )
        poster_path = str(item.get('poster_path') or '').strip()
        poster_url = f'{TMDB_IMAGE_BASE}{poster_path}' if poster_path else ''

        bms_url = f'https://in.bookmyshow.com/explore/movies-erode?languages={lang_name.lower()}'
        out.append({
            'tmdb_id': tid,
            'title': title,
            'city': 'Erode',
            'languages': lang_name,
            'certification': 'UA13+',
            'rating': _format_rating(item.get('vote_average'), item.get('vote_count')),
            'votes': _format_votes(item.get('vote_count')),
            'genres': genres,
            'runtime': runtime_map.get(tid, ''),
            'poster_url': poster_url,
            'release_date': str(item.get('release_date') or ''),
            'bookmyshow_url': bms_url,
        })

    return out


def sync_tmdb_movies_to_db(max_add: int = 12) -> dict:
    """
    Upserts live TMDB India Now Playing movies into NowShowingMovie WITHOUT
    overwriting curated BookMyShow /buytickets/ URLs, ratings, votes,
    promoted flags, active/hidden choices, or Erode theater showtimes.
    """
    from .models import NowShowingMovie

    tmdb_items = fetch_now_playing_india(limit=max(12, max_add))
    existing_movies = list(NowShowingMovie.objects.all())
    by_key = {_normalize_title_key(m.title): m for m in existing_movies}

    created = 0
    updated = 0
    skipped = 0
    next_order = max((m.display_order for m in existing_movies), default=0) + 1

    for item in tmdb_items:
        key = _normalize_title_key(item['title'])
        existing = by_key.get(key)
        if existing:
            changed_fields: list[str] = []
            if not existing.poster_url and item['poster_url']:
                existing.poster_url = item['poster_url']
                changed_fields.append('poster_url')
            if not existing.runtime and item['runtime']:
                existing.runtime = item['runtime']
                changed_fields.append('runtime')
            if not existing.genres and item['genres']:
                existing.genres = item['genres']
                changed_fields.append('genres')
            if not existing.rating and item['rating']:
                existing.rating = item['rating']
                changed_fields.append('rating')
            if not existing.votes and item['votes']:
                existing.votes = item['votes']
                changed_fields.append('votes')
            if changed_fields:
                changed_fields.append('updated_at')
                existing.save(update_fields=changed_fields)
                updated += 1
            else:
                skipped += 1
            continue

        if created >= max_add:
            skipped += 1
            continue

        movie = NowShowingMovie.objects.create(
            title=item['title'],
            city='Erode',
            languages=item['languages'],
            certification=item['certification'],
            rating=item['rating'],
            votes=item['votes'],
            genres=item['genres'],
            runtime=item['runtime'],
            poster_url=item['poster_url'],
            bookmyshow_url=item['bookmyshow_url'],
            is_promoted=False,
            # TMDB only knows India-wide releases (not Erode city theaters).
            # Keep newly discovered movies inactive/unverified until an admin
            # confirms an Erode BookMyShow /buytickets/ link or theater showtime.
            is_active=False,
            display_order=next_order,
        )
        next_order += 1
        by_key[key] = movie
        created += 1

    return {'created': created, 'updated': updated, 'skipped': skipped, 'fetched': len(tmdb_items)}
