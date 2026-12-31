import json
from django.core.management.base import BaseCommand, CommandError
from core.tmdb_client import is_tmdb_configured, run_daily_movie_sync


class Command(BaseCommand):
    help = 'Sync Now Showing & Upcoming India movies from TMDB (safe for daily cron jobs).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--max-add',
            type=int,
            default=10,
            help='Maximum number of newly discovered movies to queue in Unverified (default: 10).',
        )
        parser.add_argument(
            '--force',
            action='store_true',
            help='Run sync even if another sync completed within the last 20 hours.',
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Preview changes without writing to the database or audit log.',
        )

    def handle(self, *args, **options):
        if not is_tmdb_configured():
            raise CommandError('TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN is not configured.')

        max_add = max(1, min(30, int(options['max_add'])))
        force = bool(options['force'])
        dry_run = bool(options['dry_run'])

        try:
            summary = run_daily_movie_sync(
                max_add=max_add,
                force=force,
                min_interval_hours=20.0,
                source='cron_cli',
                actor_name='manage.py sync_movies',
                dry_run=dry_run,
            )
        except Exception as exc:
            raise CommandError(f'Movie sync failed: {exc}') from exc

        self.stdout.write(json.dumps(summary, indent=2))
        if summary.get('skipped_fresh'):
            self.stdout.write(
                self.style.WARNING(
                    f"Skipped: already synced recently at {summary.get('last_synced_at')} (pass --force to run anyway)."
                )
            )
        else:
            mode = 'DRY RUN ' if dry_run else ''
            self.stdout.write(
                self.style.SUCCESS(
                    f"{mode}Sync complete: updated={summary['updated']}, "
                    f"created={summary['created']}, skipped={summary['skipped']}, fetched={summary['fetched']}"
                )
            )
