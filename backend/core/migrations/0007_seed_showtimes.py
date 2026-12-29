from datetime import date
from django.db import migrations


IRANDU_VAANAM_SHOWS = [
    # Sri Sakthi Cinemas: Erode
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '03:10 PM', '4K DOLBY ATMOS', 'sold_out', 1),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '04:00 PM', 'DOLBY 7.1', 'fast_filling', 2),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '04:20 PM', 'DOLBY 7.1', 'fast_filling', 3),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '05:00 PM', 'DOLBY ATMOS', 'fast_filling', 4),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '06:20 PM', '4K DOLBY ATMOS', 'fast_filling', 5),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '07:00 PM', 'DOLBY 7.1', 'fast_filling', 6),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '07:20 PM', 'DOLBY 7.1', 'fast_filling', 7),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '07:35 PM', 'DOLBY 7.1', 'fast_filling', 8),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '08:00 PM', 'DOLBY ATMOS', 'fast_filling', 9),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '09:30 PM', '4K DOLBY ATMOS', 'fast_filling', 10),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '10:05 PM', 'DOLBY 7.1', 'available', 11),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '10:40 PM', 'DOLBY 7.1', 'available', 12),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '10:45 PM', 'DOLBY 7.1', 'available', 13),
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-29', '11:05 PM', 'DOLBY ATMOS', 'available', 14),
    # Aanoor Theatre A/C Dolby Atmos: Erode
    ('Aanoor Theatre A/C Dolby Atmos: Erode', 'Erode', True, True, '2026-12-29', '04:15 PM', '4K DOLBY ATMOS', 'fast_filling', 1),
    ('Aanoor Theatre A/C Dolby Atmos: Erode', 'Erode', True, True, '2026-12-29', '07:30 PM', '4K DOLBY ATMOS', 'fast_filling', 2),
    ('Aanoor Theatre A/C Dolby Atmos: Erode', 'Erode', True, True, '2026-12-29', '10:45 PM', '4K DOLBY ATMOS', 'available', 3),
    # Anna Theatre A/C: Erode
    ('Anna Theatre A/C: Erode', 'Brough Road, Erode', True, False, '2026-12-29', '04:30 PM', '', 'fast_filling', 1),
    ('Anna Theatre A/C: Erode', 'Brough Road, Erode', True, False, '2026-12-29', '07:00 PM', '', 'fast_filling', 2),
    ('Anna Theatre A/C: Erode', 'Brough Road, Erode', True, False, '2026-12-29', '07:45 PM', '', 'available', 3),
    ('Anna Theatre A/C: Erode', 'Brough Road, Erode', True, False, '2026-12-29', '10:15 PM', '', 'available', 4),
    # Sangeetha Theatre A/C 4K Dolby 7.1: Erode
    ('Sangeetha Theatre A/C 4K Dolby 7.1: Erode', 'Sathy Road, Erode', True, False, '2026-12-29', '07:30 PM', 'DOLBY 7.1/4K', 'available', 1),
    ('Sangeetha Theatre A/C 4K Dolby 7.1: Erode', 'Sathy Road, Erode', True, False, '2026-12-29', '10:45 PM', 'DOLBY 7.1/4K', 'available', 2),
]

MOONWALK_SHOWS = [
    ('Sri Sakthi Cinemas: Erode', 'Mettur Road, Edayankattuvalasu', True, True, '2026-12-30', '10:15 AM', 'DOLBY 7.1', 'available', 1),
]


def seed_showtimes(apps, schema_editor):
    NowShowingMovie = apps.get_model('core', 'NowShowingMovie')
    MovieShowtime = apps.get_model('core', 'MovieShowtime')

    irandu = NowShowingMovie.objects.filter(title='Irandu Vaanam', city='Erode').first()
    if irandu:
        if not irandu.runtime:
            irandu.runtime = '2h 38m'
        irandu.genres = 'Drama, Romantic'
        irandu.save(update_fields=['runtime', 'genres'])
        for theater, area, m_ticket, has_food, d_str, t_lbl, fmt, avail, order in IRANDU_VAANAM_SHOWS:
            MovieShowtime.objects.get_or_create(
                movie=irandu,
                theater_name=theater,
                show_date=date.fromisoformat(d_str),
                time_label=t_lbl,
                defaults={
                    'theater_area': area,
                    'is_non_cancellable': True,
                    'has_m_ticket': m_ticket,
                    'has_food': has_food,
                    'format_label': fmt,
                    'availability': avail,
                    'display_order': order,
                },
            )

    moonwalk = NowShowingMovie.objects.filter(title='Moonwalk', city='Erode').first()
    if moonwalk:
        for theater, area, m_ticket, has_food, d_str, t_lbl, fmt, avail, order in MOONWALK_SHOWS:
            MovieShowtime.objects.get_or_create(
                movie=moonwalk,
                theater_name=theater,
                show_date=date.fromisoformat(d_str),
                time_label=t_lbl,
                defaults={
                    'theater_area': area,
                    'is_non_cancellable': True,
                    'has_m_ticket': m_ticket,
                    'has_food': has_food,
                    'format_label': fmt,
                    'availability': avail,
                    'display_order': order,
                },
            )


def unseed_showtimes(apps, schema_editor):
    MovieShowtime = apps.get_model('core', 'MovieShowtime')
    MovieShowtime.objects.filter(
        movie__title__in=['Irandu Vaanam', 'Moonwalk'],
        movie__city='Erode',
    ).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0006_movieshowtime'),
    ]

    operations = [
        migrations.RunPython(seed_showtimes, unseed_showtimes),
    ]
