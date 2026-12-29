from datetime import date
from django.db import migrations


THAGAPPAN_SHOWS = [
    # A Square Cinemas Annapoorani Dolby A/c 7.1 Sony 4K
    ('A Square Cinemas Annapoorani Dolby A/c 7.1 Sony 4K', 'Vairapalayam Road, Erode', False, True, False, '2026-12-29', '06:30 PM', '4K DOLBY 7.1', 'available', 1),
    ('A Square Cinemas Annapoorani Dolby A/c 7.1 Sony 4K', 'Vairapalayam Road, Erode', False, True, False, '2026-12-29', '10:15 PM', '4K DOLBY 7.1', 'available', 2),
    # Sangeetha Theatre A/C 4K Dolby 7.1: Erode
    ('Sangeetha Theatre A/C 4K Dolby 7.1: Erode', 'Sathy Road, Erode', True, False, False, '2026-12-29', '04:30 PM', 'DOLBY 7.1/4K', 'available', 1),
    # Sri Murugan Theatre A/C DTS: Ammapettai
    ('Sri Murugan Theatre A/C DTS: Ammapettai', 'Ammapettai, Erode', False, False, False, '2026-12-29', '06:15 PM', '', 'available', 1),
    ('Sri Murugan Theatre A/C DTS: Ammapettai', 'Ammapettai, Erode', False, False, False, '2026-12-29', '09:30 PM', '', 'available', 2),
]


def seed_thagappan(apps, schema_editor):
    NowShowingMovie = apps.get_model('core', 'NowShowingMovie')
    MovieShowtime = apps.get_model('core', 'MovieShowtime')

    movie = NowShowingMovie.objects.filter(title='Thagappan', city='Erode').first()
    if not movie:
        return

    movie.runtime = '2h 22m'
    movie.genres = 'Drama, Family'
    movie.save(update_fields=['runtime', 'genres'])

    for theater, area, non_cancel, m_ticket, has_food, d_str, t_lbl, fmt, avail, order in THAGAPPAN_SHOWS:
        MovieShowtime.objects.get_or_create(
            movie=movie,
            theater_name=theater,
            show_date=date.fromisoformat(d_str),
            time_label=t_lbl,
            defaults={
                'theater_area': area,
                'is_non_cancellable': non_cancel,
                'has_m_ticket': m_ticket,
                'has_food': has_food,
                'format_label': fmt,
                'availability': avail,
                'display_order': order,
            },
        )


def unseed_thagappan(apps, schema_editor):
    MovieShowtime = apps.get_model('core', 'MovieShowtime')
    MovieShowtime.objects.filter(movie__title='Thagappan', movie__city='Erode').delete()


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0008_update_bookmyshow_urls'),
    ]

    operations = [
        migrations.RunPython(seed_thagappan, unseed_thagappan),
    ]
