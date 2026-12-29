from django.db import migrations

SEED_ERODE_MOVIES = [
    {
        'title': 'Moonwalk',
        'city': 'Erode',
        'languages': 'Tamil',
        'certification': 'UA16+',
        'rating': '9/10',
        'votes': '4.7K+',
        'genres': 'Comedy, Family, Musical',
        'runtime': '2h 13m',
        'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
        'is_promoted': True,
        'display_order': 1,
    },
    {
        'title': 'Irandu Vaanam',
        'city': 'Erode',
        'languages': 'Tamil',
        'certification': 'UA13+',
        'rating': '9.7/10',
        'votes': '59.9K+',
        'genres': 'Drama, Thriller',
        'runtime': '',
        'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
        'is_promoted': False,
        'display_order': 2,
    },
    {
        'title': 'Thagappan',
        'city': 'Erode',
        'languages': 'Tamil',
        'certification': 'UA13+',
        'rating': '9.1/10',
        'votes': '3.8K+',
        'genres': 'Family, Drama',
        'runtime': '',
        'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
        'is_promoted': False,
        'display_order': 3,
    },
    {
        'title': 'Love Bite',
        'city': 'Erode',
        'languages': 'Tamil',
        'certification': 'UA16+',
        'rating': '9/10',
        'votes': '29.7K+',
        'genres': 'Comedy, Romance',
        'runtime': '',
        'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
        'is_promoted': False,
        'display_order': 4,
    },
    {
        'title': 'Avengers: Doomsday',
        'city': 'Erode',
        'languages': 'English, Hindi, Tamil, Telugu',
        'certification': 'UA13+',
        'rating': '8.3/10',
        'votes': '330K+',
        'genres': 'Action, Sci-Fi, Adventure',
        'runtime': '',
        'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
        'is_promoted': False,
        'display_order': 5,
    },
    {
        'title': 'King',
        'city': 'Erode',
        'languages': 'Hindi, Tamil, Telugu',
        'certification': 'UA16+',
        'rating': '8.2/10',
        'votes': '88.4K+',
        'genres': 'Action, Thriller',
        'runtime': '',
        'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
        'is_promoted': False,
        'display_order': 6,
    },
    {
        'title': 'Ramayana',
        'city': 'Erode',
        'languages': 'Hindi, Kannada, Telugu, Tamil',
        'certification': 'U',
        'rating': '9.1/10',
        'votes': '626K+',
        'genres': 'Epic, Mythology, Drama',
        'runtime': '',
        'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
        'is_promoted': False,
        'display_order': 7,
    },
]


def seed_erode_movies(apps, schema_editor):
    NowShowingMovie = apps.get_model('core', 'NowShowingMovie')
    for entry in SEED_ERODE_MOVIES:
        NowShowingMovie.objects.get_or_create(
            title=entry['title'],
            city=entry['city'],
            defaults={**entry, 'is_active': True},
        )


def unseed_erode_movies(apps, schema_editor):
    NowShowingMovie = apps.get_model('core', 'NowShowingMovie')
    titles = [entry['title'] for entry in SEED_ERODE_MOVIES]
    NowShowingMovie.objects.filter(title__in=titles, city='Erode').delete()


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0004_nowshowingmovie'),
    ]

    operations = [
        migrations.RunPython(seed_erode_movies, unseed_erode_movies),
    ]
