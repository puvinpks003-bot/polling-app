from django.db import migrations


def backfill_super_admin_roles(apps, schema_editor):
    AdminUser = apps.get_model('core', 'AdminUser')
    AdminUser.objects.filter(is_superuser=True).update(
        admin_role='super_admin',
        is_super_admin=True,
    )
    AdminUser.objects.filter(is_super_admin=True).update(
        admin_role='super_admin',
        is_superuser=True,
    )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0005_securityalert_adminuser_admin_role_and_more'),
    ]

    operations = [
        migrations.RunPython(backfill_super_admin_roles, noop_reverse),
    ]
