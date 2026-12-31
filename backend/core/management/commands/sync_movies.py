import json
from django.core.management.base import BaseCommand, CommandError
from core.seats_sync import sync_seats_erode_movies
from core.tmdb_client import is_tmdb_configured, run_daily_movie_sync


class Command(BaseCommand):
    help = 'Sync all live movies running in Erode from seats.movie (free, zero API keys needed).'

    def add_arguments(self, parser):
        parser.add_argument('--city', type=str, default='Erode', help='City slug for seats.movie (default: Erode).')
        parser.add_argument('--include-tmdb', action='store_true', help='Also run optional TMDB metadata enrichment.')
        parser.add_argument('--dry-run', action='store_true', help='Preview changes without writing to the database.')

    def handle(self, *args, **options):
        city = (options['city'] or 'Erode').strip() or 'Erode'
        dry_run = bool(options['dry_run'])

        try:
            seats_res = sync_seats_erode_movies(
                city=city,
                source='cron_cli',
                actor_name='manage.py sync_movies',
                dry_run=dry_run,
                prune_stale=True,
            )
        except Exception as exc:
            raise CommandError(f'seats.movie sync failed: {exc}') from exc

        output = {'seats': seats_res}
        if options['include_tmdb'] and is_tmdb_configured():
            try:
                output['tmdb'] = run_daily_movie_sync(
                    max_add=10,
                    force=True,
                    source='cron_cli',
                    actor_name='manage.py sync_movies',
                    dry_run=dry_run,
                )
            except Exception as exc:
                self.stderr.write(self.style.WARNING(f'TMDB sync error: {exc}'))

        self.stdout.write(json.dumps(output, indent=2))
        mode = 'DRY RUN ' if dry_run else ''
        self.stdout.write(
            self.style.SUCCESS(
                f"{mode}seats.movie Erode sync complete: movies={seats_res['movies_found']}, "
                f"created={seats_res['created']}, updated={seats_res['updated']}, "
                f"activated={seats_res['activated']}, deactivated={seats_res['deactivated']}"
            )
        )
