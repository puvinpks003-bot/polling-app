from datetime import date
from django.db import migrations


def switch_to_district(apps, schema_editor):
    NowShowingMovie = apps.get_model('core', 'NowShowingMovie')
    MovieShowtime = apps.get_model('core', 'MovieShowtime')

    # Remove old BookMyShow seeded past showtimes (e.g. 2026-12-29)
    MovieShowtime.objects.filter(show_date__lt=date(2026, 12, 31)).delete()

    # Clear legacy BookMyShow URLs from remaining showtimes & movies
    for show in MovieShowtime.objects.filter(bookmyshow_url__icontains='bookmyshow.com'):
        show.bookmyshow_url = ''
        show.save(update_fields=['bookmyshow_url'])

    for movie in NowShowingMovie.objects.filter(bookmyshow_url__icontains='bookmyshow.com'):
        movie.bookmyshow_url = ''
        movie.save(update_fields=['bookmyshow_url'])


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0009_seed_thagappan_showtimes'),
    ]

    operations = [
        migrations.RunPython(switch_to_district, noop_reverse),
    ]
