from django.db import migrations


VERIFIED_BOOKMYSHOW_URLS = {
    'Moonwalk': 'https://in.bookmyshow.com/movies/erode/moonwalk/buytickets/ET00482656',
    'Irandu Vaanam': 'https://in.bookmyshow.com/movies/erode/irandu-vaanam/buytickets/ET00518849',
    'Thagappan': 'https://in.bookmyshow.com/movies/erode/thagappan/buytickets/ET00523871',
    'Love Bite': 'https://in.bookmyshow.com/movies/erode/love-bite/buytickets/ET00526464',
    'Avengers: Doomsday': 'https://in.bookmyshow.com/movies/erode/avengers-doomsday/buytickets/ET00439706',
    'King': 'https://in.bookmyshow.com/movies/erode/king/buytickets/ET00455480',
    'Ramayana': 'https://in.bookmyshow.com/movies/erode/ramayana/buytickets/ET00451914',
}


def update_urls(apps, schema_editor):
    NowShowingMovie = apps.get_model('core', 'NowShowingMovie')
    for title, url in VERIFIED_BOOKMYSHOW_URLS.items():
        movie = NowShowingMovie.objects.filter(title=title, city='Erode').first()
        if movie and (
            not movie.bookmyshow_url
            or '/explore/movies-' in movie.bookmyshow_url
        ):
            movie.bookmyshow_url = url
            movie.save(update_fields=['bookmyshow_url', 'updated_at'])


def revert_urls(apps, schema_editor):
    NowShowingMovie = apps.get_model('core', 'NowShowingMovie')
    for title in VERIFIED_BOOKMYSHOW_URLS:
        NowShowingMovie.objects.filter(title=title, city='Erode').update(
            bookmyshow_url='https://in.bookmyshow.com/explore/movies-erode?languages=tamil'
        )


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0007_seed_showtimes'),
    ]

    operations = [
        migrations.RunPython(update_urls, revert_urls),
    ]
