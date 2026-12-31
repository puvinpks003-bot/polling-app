import html
import re
import urllib.error
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

from django.utils import timezone

IST = ZoneInfo('Asia/Kolkata')
SEATS_BASE_URL = 'https://seats.movie'
SEATS_ERODE_URL = 'https://seats.movie/erode'


def _normalize_title_key(title: str) -> str:
    return re.sub(r'[^a-z0-9]+', '', (title or '').lower())


def _clean_text(raw: str) -> str:
    unescaped = html.unescape(raw or '')
    return re.sub(r'\s+', ' ', unescaped).strip()


def fetch_seats_erode_movies(city: str = 'Erode', timeout: float = 12.0) -> list[dict]:
    """
    Fetches all movies currently running in `city` from `https://seats.movie/<city>`.
    seats.movie aggregates both BookMyShow and District cinemas for Erode in one
    clean public HTML listing with direct per-movie seat-map URLs.
    """
    city_slug = re.sub(r'[^a-z0-9]+', '-', (city or 'erode').lower()).strip('-') or 'erode'
    url = f'{SEATS_BASE_URL}/{city_slug}'

    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': 'SG-ONE-Polling-Console/1.0',
            'Accept': 'text/html,application/xhtml+xml',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                raise RuntimeError(f'seats.movie returned HTTP {resp.status}')
            body = resp.read().decode('utf-8', errors='replace')
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f'seats.movie HTTP error ({exc.code})') from exc
    except Exception as exc:
        raise RuntimeError(f'Could not reach seats.movie: {exc}') from exc

    # Locate the main movie grid container up to the next major section
    grid_start = re.search(r'data-testid=["\']movie-grid["\'][^>]*>', body, flags=re.I)
    if grid_start:
        rest = body[grid_start.end():]
        # Stop before any footer or FAQ section so we only match movie-grid cards
        section_end = re.search(r'<section\b|<footer\b', rest, flags=re.I)
        search_area = rest[:section_end.start()] if section_end else rest
    else:
        search_area = body

    card_pattern = re.compile(
        rf'(<a\s+[^>]*href=["\'](/{re.escape(city_slug)}/movies/[^"\']+)["\'][^>]*>.*?</a>)',
        flags=re.S | re.I,
    )

    movies: list[dict] = []
    seen_keys: set[str] = set()

    for full_card, rel_href in card_pattern.findall(search_area):
        img_match = re.search(r'<img\s+[^>]*src=["\']([^"\']+)["\']', full_card, flags=re.I)
        alt_match = re.search(r'<img\s+[^>]*alt=["\']([^"\']+)["\']', full_card, flags=re.I)
        title = _clean_text(alt_match.group(1)) if alt_match else ''
        if not title:
            continue

        key = _normalize_title_key(title)
        if not key or key in seen_keys:
            continue
        seen_keys.add(key)

        poster_url = html.unescape(img_match.group(1).strip()) if img_match else ''
        if poster_url.startswith('//'):
            poster_url = f'https:{poster_url}'
        elif poster_url.startswith('/'):
            poster_url = f'{SEATS_BASE_URL}{poster_url}'
        if not poster_url.startswith(('https://', 'http://')):
            poster_url = ''

        # Extract visible text tokens inside the card (cert, title, genres, likes/rating)
        raw_texts = [_clean_text(t) for t in re.findall(r'>([^<]+)<', full_card)]
        texts = [t for t in raw_texts if t and t.lower() not in {'find best seats', 'view showtimes'}]

        certification = ''
        genres = ''
        votes = ''

        for t in texts:
            if t == title:
                continue
            if not certification and re.match(r'^(U|UA\d*\+?|A|S|PG-?\d*)$', t, flags=re.I):
                certification = t.upper()
            elif re.search(r'\b(Likes|Votes)\b', t, flags=re.I):
                votes = t
            elif '·' in t or (not genres and len(t) <= 60 and re.match(r'^[A-Za-z,\s\-·]+$', t)):
                cleaned_genres = re.sub(r'\s*·\s*', ', ', t)
                genres = re.sub(r'\s*,\s*', ', ', cleaned_genres).strip(' ,')

        seats_url = f'{SEATS_BASE_URL}{rel_href.split("?")[0]}'
        movies.append({
            'title': title,
            'city': city,
            'poster_url': poster_url,
            'certification': certification or 'UA13+',
            'genres': genres[:180],
            'votes': votes[:40],
            'seats_url': seats_url,
        })

    return movies


def _fetch_movie_languages_from_page(city: str = 'Erode') -> dict[str, str]:
    """
    Best-effort helper reading seats.movie language filter pages
    (e.g. /erode/tamil-movies) so every movie card gets accurate languages.
    """
    city_slug = re.sub(r'[^a-z0-9]+', '-', (city or 'erode').lower()).strip('-') or 'erode'
    lang_map: dict[str, list[str]] = {}
    for lang in ('Tamil', 'English', 'Hindi', 'Malayalam', 'Telugu', 'Kannada'):
        url = f'{SEATS_BASE_URL}/{city_slug}/{lang.lower()}-movies'
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'SG-ONE-Polling-Console/1.0'})
            with urllib.request.urlopen(req, timeout=6.0) as resp:
                if resp.status != 200:
                    continue
                body = resp.read().decode('utf-8', errors='replace')
            for alt in re.findall(r'<img\s+[^>]*alt=["\']([^"\']+)["\']', body, flags=re.I):
                k = _normalize_title_key(_clean_text(alt))
                if k:
                    bucket = lang_map.setdefault(k, [])
                    if lang not in bucket:
                        bucket.append(lang)
        except Exception:
            continue
    return {k: ', '.join(v)[:180] for k, v in lang_map.items()}


def sync_seats_erode_movies(
    city: str = 'Erode',
    source: str = 'scheduled',
    actor_name: str = 'scheduler',
    dry_run: bool = False,
    prune_stale: bool = True,
) -> dict:
    """
    Syncs the complete live list of movies running in `city` from seats.movie
    (combines ALL BookMyShow + District theaters in Erode with zero API cost).
    - Activates every movie currently running on `seats.movie/<city>`.
    - Sets each movie's booking URL (`bookmyshow_url` column) to its exact
      `https://seats.movie/<city>/movies/<slug>` page.
    - Deactivates ended movies no longer listed on `seats.movie/<city>` when
      `prune_stale=True`.
    """
    from .models import AuditLog, NowShowingMovie

    fetched_items = fetch_seats_erode_movies(city=city)
    if not fetched_items:
        raise RuntimeError('seats.movie returned 0 movies; aborted to protect existing listings.')

    lang_by_key = _fetch_movie_languages_from_page(city=city) if not dry_run else {}

    existing_movies = list(NowShowingMovie.objects.all())
    by_key = {_normalize_title_key(m.title): m for m in existing_movies}

    created = 0
    updated = 0
    activated = 0
    deactivated = 0
    active_keys: set[str] = set()
    titles_synced: list[str] = []

    for idx, item in enumerate(fetched_items, start=1):
        title = item['title']
        key = _normalize_title_key(title)
        active_keys.add(key)
        titles_synced.append(title)

        languages = lang_by_key.get(key) or ''
        existing = by_key.get(key)

        if existing:
            changed_fields: list[str] = []
            if not existing.is_active:
                existing.is_active = True
                changed_fields.append('is_active')
                activated += 1
            if existing.bookmyshow_url != item['seats_url']:
                existing.bookmyshow_url = item['seats_url']
                changed_fields.append('bookmyshow_url')
            if item['poster_url'] and existing.poster_url != item['poster_url']:
                existing.poster_url = item['poster_url']
                changed_fields.append('poster_url')
            if item['certification'] and not existing.certification:
                existing.certification = item['certification']
                changed_fields.append('certification')
            if item['genres'] and not existing.genres:
                existing.genres = item['genres']
                changed_fields.append('genres')
            if item['votes'] and not existing.votes:
                existing.votes = item['votes']
                changed_fields.append('votes')
            if languages and not existing.languages:
                existing.languages = languages
                changed_fields.append('languages')
            if existing.display_order != idx:
                existing.display_order = idx
                changed_fields.append('display_order')

            if changed_fields:
                if not dry_run:
                    changed_fields.append('updated_at')
                    existing.save(update_fields=changed_fields)
                updated += 1
        else:
            if not dry_run:
                movie = NowShowingMovie.objects.create(
                    title=title,
                    city=city,
                    languages=languages or 'Tamil',
                    certification=item['certification'] or 'UA13+',
                    rating='',
                    votes=item['votes'],
                    genres=item['genres'],
                    runtime='',
                    poster_url=item['poster_url'],
                    bookmyshow_url=item['seats_url'],
                    is_promoted=False,
                    is_active=True,
                    display_order=idx,
                )
                by_key[key] = movie
            created += 1

    if prune_stale and active_keys and not dry_run:
        for m in NowShowingMovie.objects.filter(is_active=True):
            if _normalize_title_key(m.title) not in active_keys:
                m.is_active = False
                m.save(update_fields=['is_active', 'updated_at'])
                deactivated += 1

    summary = {
        'provider': 'seats_movie',
        'city': city,
        'fetched': len(fetched_items),
        'movies_found': len(fetched_items),
        'movie_titles': titles_synced,
        'created': created,
        'updated': updated,
        'activated': activated,
        'deactivated': deactivated,
        'skipped': 0,
        'synced_at': timezone.now().isoformat(),
        'source': source,
        'dry_run': dry_run,
    }
    if not dry_run:
        user_type = 'admin' if source == 'manual' else 'system'
        AuditLog.objects.create(
            action='MOVIE_SYNC',
            user_type=user_type,
            actor_name=(actor_name or 'scheduler')[:150],
            target_model='NowShowingMovie',
            details={
                'source': source,
                'provider': 'seats_movie',
                'city': city,
                'created': created,
                'updated': updated,
                'activated': activated,
                'deactivated': deactivated,
                'fetched': len(fetched_items),
                'skipped': 0,
                'synced_at': summary['synced_at'],
            },
        )
    return summary
