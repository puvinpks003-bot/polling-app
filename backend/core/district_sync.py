import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

IST = ZoneInfo('Asia/Kolkata')
APIFY_ACTOR_ID = 'monknwarriors~district-showtimes-scraper'
APIFY_API_BASE = 'https://api.apify.com/v2'

_TAG_HOUR_WINDOWS = (
    ('8_am_to_12_pm', 8, 12),
    ('12_pm_to_4_pm', 12, 16),
    ('4_pm_to_7_pm', 16, 19),
    ('7_pm_to_12_am', 19, 24),
)


def is_apify_configured() -> bool:
    return bool((os.getenv('APIFY_API_TOKEN') or '').strip())


def _normalize_title_key(title: str) -> str:
    return re.sub(r'[^a-z0-9]+', '', (title or '').lower())


def _format_duration(minutes) -> str:
    try:
        mins_total = int(minutes)
    except (TypeError, ValueError):
        return ''
    if mins_total <= 0:
        return ''
    hours = mins_total // 60
    mins = mins_total % 60
    if hours and mins:
        return f'{hours}h {mins}m'
    if hours:
        return f'{hours}h'
    return f'{mins}m'


def _parse_district_time_ist(raw_dt: str, session_tags: str = '', fallback_date: str = '') -> tuple[date, str]:
    """
    Parses District scraper `show_datetime_ist` and formats it as 12-hour IST.
    The upstream actor sometimes stamps UTC wall-clock times with `+05:30`; we
    verify the hour against `session_tags` (e.g. `12_pm_to_4_pm`) and apply
    the +5h30m shift when needed so showtimes always match actual IST hours.
    """
    raw = str(raw_dt or '').strip()
    tags = str(session_tags or '').lower()

    if raw:
        naive_part = raw.replace('Z', '')
        naive_part = re.sub(r'[+-]\d{2}:\d{2}$', '', naive_part)
        try:
            dt = datetime.fromisoformat(naive_part)
            shifted = dt + timedelta(hours=5, minutes=30)

            needs_shift = False
            matched_window = False
            for tag_name, h_start, h_end in _TAG_HOUR_WINDOWS:
                if tag_name in tags:
                    matched_window = True
                    raw_ok = h_start <= dt.hour < h_end
                    shifted_ok = h_start <= shifted.hour < h_end
                    if not raw_ok and shifted_ok:
                        needs_shift = True
                        break

            # Secondary heuristic when no session_tag window matched:
            # Indian commercial cinema shows rarely run between 01:00 and 07:30 AM.
            if not matched_window and 1 <= dt.hour < 8 and 8 <= shifted.hour <= 23:
                needs_shift = True

            final_dt = shifted if needs_shift else dt
            return final_dt.date(), final_dt.strftime('%I:%M %p')
        except ValueError:
            pass

    try:
        parsed_date = date.fromisoformat(str(fallback_date or '').strip())
    except ValueError:
        parsed_date = datetime.now(IST).date()
    return parsed_date, '10:00 AM'


def _map_availability(seats_available, seats_total, occupancy_pct) -> str:
    try:
        total = int(seats_total) if seats_total is not None else 0
    except (TypeError, ValueError):
        total = 0
    try:
        avail = int(seats_available) if seats_available is not None else 0
    except (TypeError, ValueError):
        avail = 0
    try:
        occ = float(occupancy_pct) if occupancy_pct is not None else 0.0
    except (TypeError, ValueError):
        occ = 0.0

    if total > 0 and avail <= 0:
        return 'sold_out'
    if occ >= 85:
        return 'almost_full'
    if occ >= 55:
        return 'fast_filling'
    return 'available'


def _clean_area_from_address(address: str, city: str) -> str:
    addr = str(address or '').strip()
    if not addr:
        return city
    # Remove trailing ", India" and pincode suffix for compact display
    addr = re.sub(r',?\s*India\s*$', '', addr, flags=re.IGNORECASE).strip()
    addr = re.sub(r',?\s*Tamil\s+Nadu\s*\d{6}\s*$', '', addr, flags=re.IGNORECASE).strip()
    addr = re.sub(r'\s*\d{6}\s*$', '', addr).strip(' ,')
    parts = [p.strip() for p in addr.split(',') if p.strip()]
    if len(parts) >= 2:
        return ', '.join(parts[-2:])[:180]
    return (parts[0] if parts else city)[:180]


def _format_show_label(item: dict) -> str:
    fmt = str(item.get('screen_format') or '').strip()
    prem = str(item.get('premium_label') or '').strip()
    parts = [p for p in (fmt, prem) if p]
    label = ' '.join(parts)
    if not label:
        return ''
    return label[:60]


def _apify_request_json(url: str, method: str = 'GET', payload: dict | None = None, timeout: float = 50.0):
    token = (os.getenv('APIFY_API_TOKEN') or '').strip()
    if not token:
        raise RuntimeError('APIFY_API_TOKEN is not configured.')

    headers = {
        'Authorization': f'Bearer {token}',
        'Accept': 'application/json',
        'User-Agent': 'SG-ONE-Polling-Console/1.0',
    }
    data = None
    if payload is not None:
        headers['Content-Type'] = 'application/json'
        data = json.dumps(payload).encode('utf-8')

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode('utf-8')
            return json.loads(raw) if raw else []
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f'Apify API error ({exc.code}).') from exc
    except Exception as exc:
        raise RuntimeError(f'Could not reach Apify API: {exc}') from exc


def fetch_district_erode_showtimes(
    city: str = 'Erode',
    target_date: str | None = None,
    max_movies: int = 15,
    dataset_id: str | None = None,
) -> list[dict]:
    """
    Fetches verified live showtimes for `city` from Apify's
    `monknwarriors/district-showtimes-scraper` actor (or reads an existing
    completed `dataset_id` to avoid duplicate charges).
    """
    if dataset_id:
        safe_id = urllib.parse.quote(str(dataset_id).strip(), safe='')
        url = f'{APIFY_API_BASE}/datasets/{safe_id}/items?limit=500'
        items = _apify_request_json(url, method='GET', timeout=25.0)
        return items if isinstance(items, list) else []

    run_date = str(target_date or datetime.now(IST).date().isoformat()).strip()
    payload = {
        'cities': [city],
        'maxMoviesPerCity': max(1, min(30, int(max_movies))),
        'dateMode': 'EXPLICIT_DATES',
        'dates': [run_date],
        'includeFarCinemas': False,
        'outputMode': 'SHOWTIMES',
        'proxyConfiguration': {
            'useApifyProxy': True,
            'apifyProxyGroups': ['RESIDENTIAL'],
            'apifyProxyCountry': 'IN',
        },
    }
    url = f'{APIFY_API_BASE}/acts/{APIFY_ACTOR_ID}/run-sync-get-dataset-items?timeout=45'
    items = _apify_request_json(url, method='POST', payload=payload, timeout=55.0)
    return items if isinstance(items, list) else []


def sync_district_showtimes_to_db(
    city: str = 'Erode',
    target_date: str | None = None,
    max_movies: int = 15,
    dataset_id: str | None = None,
    source: str = 'scheduled',
    actor_name: str = 'scheduler',
    dry_run: bool = False,
) -> dict:
    """
    Upserts live District showtimes for `city` into `NowShowingMovie` and
    `MovieShowtime`.
    - Activates (`is_active=True`) every movie confirmed running in Erode today
      (promoting matches previously queued in Unverified by TMDB).
    - Preserves curated BookMyShow `/buytickets/` links, ratings, votes, posters,
      and BookMyShow-only movies not listed on District.
    - Resolves posters automatically for newly added movies when missing.
    """
    from .image_resolver import resolve_option_images_batch
    from .models import AuditLog, MovieShowtime, NowShowingMovie

    raw_items = fetch_district_erode_showtimes(
        city=city,
        target_date=target_date,
        max_movies=max_movies,
        dataset_id=dataset_id,
    )

    # Group valid showtime rows by normalized movie title
    grouped: dict[str, dict] = {}
    for row in raw_items:
        if not isinstance(row, dict):
            continue
        title = str(row.get('movie_title') or '').strip()
        cinema_name = str(row.get('cinema_name') or '').strip()
        if not title or not cinema_name:
            continue

        key = _normalize_title_key(title)
        if not key:
            continue

        bucket = grouped.setdefault(
            key,
            {
                'title': title,
                'languages': str(row.get('movie_languages') or 'Tamil').strip() or 'Tamil',
                'genres': str(row.get('movie_genres') or '').strip(),
                'certification': str(row.get('censor_rating') or 'UA13+').strip(),
                'runtime': _format_duration(row.get('duration_min')),
                'rows': [],
            },
        )
        # Keep the richer language/genre string if repeated rows differ
        row_lang = str(row.get('movie_languages') or '').strip()
        if row_lang and row_lang not in bucket['languages']:
            existing_langs = [x.strip() for x in bucket['languages'].split(',') if x.strip()]
            if row_lang not in existing_langs:
                existing_langs.append(row_lang)
                bucket['languages'] = ', '.join(existing_langs)[:180]
        bucket['rows'].append(row)

    existing_movies = list(NowShowingMovie.objects.all())
    by_key = {_normalize_title_key(m.title): m for m in existing_movies}
    next_order = max((m.display_order for m in existing_movies), default=0) + 1

    # Pre-resolve posters for newly discovered movies or existing ones missing posters
    need_poster_titles: list[str] = []
    for key, bucket in grouped.items():
        existing = by_key.get(key)
        if not existing or not (existing.poster_url or '').strip():
            need_poster_titles.append(bucket['title'])

    resolved_posters: dict[str, str] = {}
    if need_poster_titles and not dry_run:
        try:
            resolved_posters = resolve_option_images_batch(need_poster_titles, 'movie') or {}
        except Exception:
            resolved_posters = {}

    movies_created = 0
    movies_updated = 0
    movies_activated = 0
    showtimes_upserted = 0
    movie_titles_synced: list[str] = []

    for key, bucket in grouped.items():
        title = bucket['title']
        movie_titles_synced.append(title)
        existing = by_key.get(key)
        poster_candidate = str(resolved_posters.get(title) or '').strip()
        if poster_candidate and not poster_candidate.startswith(('https://', 'http://')):
            poster_candidate = ''

        if existing:
            changed_fields: list[str] = []
            if not existing.is_active:
                existing.is_active = True
                changed_fields.append('is_active')
                movies_activated += 1
            if not existing.runtime and bucket['runtime']:
                existing.runtime = bucket['runtime']
                changed_fields.append('runtime')
            if not existing.genres and bucket['genres']:
                existing.genres = bucket['genres']
                changed_fields.append('genres')
            if not existing.certification and bucket['certification']:
                existing.certification = bucket['certification']
                changed_fields.append('certification')
            if not existing.poster_url and poster_candidate:
                existing.poster_url = poster_candidate
                changed_fields.append('poster_url')

            if changed_fields:
                if not dry_run:
                    changed_fields.append('updated_at')
                    existing.save(update_fields=changed_fields)
                movies_updated += 1
            movie = existing
        else:
            primary_lang = bucket['languages'].split(',')[0].strip().lower() or 'tamil'
            city_slug = re.sub(r'[^a-z0-9]+', '-', city.lower()).strip('-') or 'erode'
            fallback_bms_url = f'https://in.bookmyshow.com/explore/movies-{city_slug}?languages={primary_lang}'
            if not dry_run:
                movie = NowShowingMovie.objects.create(
                    title=title,
                    city=city,
                    languages=bucket['languages'],
                    certification=bucket['certification'] or 'UA13+',
                    rating='',
                    votes='',
                    genres=bucket['genres'][:180],
                    runtime=bucket['runtime'],
                    poster_url=poster_candidate,
                    bookmyshow_url=fallback_bms_url,
                    is_promoted=False,
                    is_active=True,
                    display_order=next_order,
                )
                by_key[key] = movie
            else:
                movie = None
            next_order += 1
            movies_created += 1

        # Sort showtimes chronologically per theater for clean display_order
        parsed_shows = []
        for row in bucket['rows']:
            show_date, time_label = _parse_district_time_ist(
                row.get('show_datetime_ist', ''),
                row.get('session_tags', ''),
                row.get('date', ''),
            )
            cinema_name = str(row.get('cinema_name') or '').strip()[:180]
            theater_area = _clean_area_from_address(row.get('cinema_address', ''), city)
            format_label = _format_show_label(row)
            availability = _map_availability(
                row.get('seats_available_total'),
                row.get('seats_total'),
                row.get('occupancy_pct'),
            )
            parsed_shows.append((show_date, cinema_name, time_label, theater_area, format_label, availability))

        theater_counters: dict[tuple[date, str], int] = {}
        for show_date, cinema_name, time_label, theater_area, format_label, availability in parsed_shows:
            counter_key = (show_date, cinema_name)
            order = theater_counters.get(counter_key, 0) + 1
            theater_counters[counter_key] = order

            if not dry_run and movie is not None:
                MovieShowtime.objects.update_or_create(
                    movie=movie,
                    theater_name=cinema_name,
                    show_date=show_date,
                    time_label=time_label,
                    defaults={
                        'theater_area': theater_area,
                        'is_non_cancellable': False,
                        'has_m_ticket': True,
                        'has_food': False,
                        'format_label': format_label,
                        'availability': availability,
                        'display_order': order,
                    },
                )
            showtimes_upserted += 1

    summary = {
        'provider': 'district_apify',
        'city': city,
        'fetched': len(raw_items),
        'movies_found': len(grouped),
        'movie_titles': sorted(movie_titles_synced),
        'created': movies_created,
        'updated': movies_updated,
        'activated': movies_activated,
        'showtimes_upserted': showtimes_upserted,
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
                'provider': 'district_apify',
                'city': city,
                'created': movies_created,
                'updated': movies_updated,
                'activated': movies_activated,
                'showtimes_upserted': showtimes_upserted,
                'fetched': len(raw_items),
                'skipped': 0,
                'synced_at': summary['synced_at'],
            },
        )
    return summary
