import json
from django.core.management.base import BaseCommand, CommandError
from core.district_sync import is_apify_configured, sync_district_showtimes_to_db
from core.tmdb_client import is_tmdb_configured, run_daily_movie_sync


class Command(BaseCommand):
    help = 'Sync live Erode theater showtimes (Apify District) and TMDB metadata (safe for daily cron).'

    def add_arguments(self, parser):
        parser.add_argument('--city', type=str, default='Erode', help='City name for District showtimes (default: Erode).')
        parser.add_argument('--date', type=str, default='', help='Target date YYYY-MM-DD (default: today IST).')
        parser.add_argument('--dataset-id', type=str, default='', help='Replay an existing Apify dataset ID (no extra run cost).')
        parser.add_argument('--max-add', type=int, default=10, help='Maximum new movies to add per provider (default: 10).')
        parser.add_argument('--force', action='store_true', help='Run sync even if synced within the last 20 hours.')
        parser.add_argument('--skip-tmdb', action='store_true', help='Skip TMDB metadata enrichment.')
        parser.add_argument('--skip-district', action='store_true', help='Skip Apify District Erode showtimes sync.')
        parser.add_argument('--dry-run', action='store_true', help='Preview changes without writing to the database.')

    def handle(self, *args, **options):
        run_district = is_apify_configured() and not options['skip_district']
        run_tmdb = is_tmdb_configured() and not options['skip_tmdb']

        if not run_district and not run_tmdb:
            raise CommandError('Neither APIFY_API_TOKEN nor TMDB credentials are configured.')

        max_add = max(1, min(30, int(options['max_add'])))
        force = bool(options['force'])
        dry_run = bool(options['dry_run'])
        dataset_id = (options['dataset_id'] or '').strip() or None
        target_date = (options['date'] or '').strip() or None
        city = (options['city'] or 'Erode').strip() or 'Erode'

        output = {}
        if run_district:
            try:
                district_res = sync_district_showtimes_to_db(
                    city=city,
                    target_date=target_date,
                    max_movies=max(10, max_add),
                    dataset_id=dataset_id,
                    source='cron_cli',
                    actor_name='manage.py sync_movies',
                    dry_run=dry_run,
                )
                output['district'] = district_res
            except Exception as exc:
                self.stderr.write(self.style.WARNING(f'District sync error: {exc}'))

        if run_tmdb:
            try:
                tmdb_res = run_daily_movie_sync(
                    max_add=max_add,
                    force=force or bool(dataset_id),
                    min_interval_hours=20.0,
                    source='cron_cli',
                    actor_name='manage.py sync_movies',
                    dry_run=dry_run,
                )
                output['tmdb'] = tmdb_res
            except Exception as exc:
                self.stderr.write(self.style.WARNING(f'TMDB sync error: {exc}'))

        if not output:
            raise CommandError('All configured movie sync providers failed.')

        self.stdout.write(json.dumps(output, indent=2))
        mode = 'DRY RUN ' if dry_run else ''
        if 'tmdb' in output:
            t = output['tmdb']
            if t.get('skipped_fresh'):
                self.stdout.write(
                    self.style.WARNING(
                        f"Skipped: already synced recently at {t.get('last_synced_at')} (pass --force to run anyway)."
                    )
                )
            else:
                self.stdout.write(
                    self.style.SUCCESS(
                        f"{mode}Sync complete: updated={t['updated']}, "
                        f"created={t['created']}, skipped={t['skipped']}, fetched={t['fetched']}"
                    )
                )
        if 'district' in output:
            d = output['district']
            self.stdout.write(
                self.style.SUCCESS(
                    f"{mode}District Erode sync complete: movies={d['movies_found']}, "
                    f"created={d['created']}, activated={d['activated']}, showtimes={d['showtimes_upserted']}"
                )
            )
