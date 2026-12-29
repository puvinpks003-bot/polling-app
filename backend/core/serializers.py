import re
from django.db.models import Q
from rest_framework import serializers
from django.utils import timezone
from .models import (
    AdminUser, Employee, Department, PollCategory, Poll,
    PollOption, PollTarget, Vote, VoteSelection,
    AnonymousParticipation, Notification, PollComment, AuditLog,
    NowShowingMovie, MovieShowtime
)


def get_eligible_employees_queryset(poll):
    """
    Returns active Employee queryset eligible to view and vote on a poll
    based on its target_audience privacy setting.
    """
    if poll.target_audience == 'all':
        return Employee.objects.filter(is_active=True)
    if poll.target_audience == 'department':
        dept_ids = poll.targets.filter(department__isnull=False).values_list('department_id', flat=True)
        return Employee.objects.filter(department_id__in=dept_ids, is_active=True)
    if poll.target_audience == 'selected_employees':
        emp_ids = poll.targets.filter(employee__isnull=False).values_list('employee_id', flat=True)
        return Employee.objects.filter(id__in=emp_ids, is_active=True)
    if poll.target_audience == 'excluded_employees':
        excluded_ids = poll.targets.filter(employee__isnull=False).values_list('employee_id', flat=True)
        return Employee.objects.filter(is_active=True).exclude(id__in=excluded_ids)
    return Employee.objects.filter(is_active=True)


def is_employee_eligible_for_poll(poll, employee):
    """Checks whether a specific employee is allowed to access and vote in a poll."""
    if not employee or not getattr(employee, 'is_active', False):
        return False
    if poll.target_audience == 'all':
        return True
    if poll.target_audience == 'department':
        return poll.targets.filter(department_id=employee.department_id).exists()
    if poll.target_audience == 'selected_employees':
        return poll.targets.filter(employee_id=employee.id).exists()
    if poll.target_audience == 'excluded_employees':
        return not poll.targets.filter(employee_id=employee.id).exists()
    return True


class DepartmentSerializer(serializers.ModelSerializer):
    employee_count = serializers.SerializerMethodField()
    code = serializers.CharField(required=False)

    class Meta:
        model = Department
        fields = ['id', 'name', 'code', 'description', 'employee_count', 'created_at']

    def get_employee_count(self, obj):
        if hasattr(obj, 'employee_count'):
            return obj.employee_count
        return obj.employees.filter(is_active=True).count()

    def create(self, validated_data):
        if not validated_data.get('code'):
            name = validated_data.get('name', '').strip()
            base_code = ''.join(c for c in name if c.isalnum()).upper()[:4] or 'DEPT'
            code = base_code
            counter = 1
            while Department.objects.filter(code=code).exists():
                code = f"{base_code[:3]}{counter}"
                counter += 1
            validated_data['code'] = code
        return super().create(validated_data)


def validate_indian_mobile(value):
    """Normalize and validate an Indian 10-digit mobile number starting with 6-9."""
    raw = str(value or '').strip()
    digits = re.sub(r'\D', '', raw)
    if len(digits) == 12 and digits.startswith('91'):
        digits = digits[2:]
    if not re.match(r'^[6-9]\d{9}$', digits):
        raise serializers.ValidationError("Please enter a valid 10-digit mobile number (starts with 6, 7, 8, or 9).")
    return f"+91{digits}", digits


def validate_optional_email_format(value):
    """Validate optional email/Gmail format and return lowercased email or None."""
    if not value or not str(value).strip():
        return None
    val = str(value).strip().lower()
    email_regex = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    if not re.match(email_regex, val):
        raise serializers.ValidationError("Please enter a valid Gmail / Email address (e.g. name@gmail.com).")
    if val.endswith('@gmail.com'):
        username = val[:-10]
        if not re.match(r'^[a-zA-Z0-9.]+$', username) or '..' in username or len(username) < 3:
            raise serializers.ValidationError("Please enter a valid Gmail address.")
    return val


class AdminUserSerializer(serializers.ModelSerializer):
    """Serializer for creating, listing, and updating AdminUser accounts."""
    name_or_id = serializers.CharField(required=True, allow_blank=False, max_length=150)
    full_name = serializers.SerializerMethodField()
    mobile_number = serializers.CharField(required=True, allow_blank=False, max_length=25)
    designation = serializers.CharField(required=True, allow_blank=False, max_length=100)
    email = serializers.CharField(required=False, allow_null=True, allow_blank=True)

    class Meta:
        model = AdminUser
        fields = [
            'id', 'username', 'name_or_id', 'full_name',
            'mobile_number', 'designation', 'email',
            'is_staff', 'is_active', 'is_super_admin',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'username', 'is_staff', 'is_super_admin', 'created_at', 'updated_at']

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.first_name or obj.username

    def to_representation(self, instance):
        raw_phone = str(instance.phone_number or '').strip()
        if raw_phone.startswith('+91'):
            clean_phone = raw_phone[3:]
        elif raw_phone.startswith('+'):
            clean_phone = raw_phone[1:]
        else:
            clean_phone = raw_phone

        return {
            'id': instance.id,
            'username': instance.username,
            'name_or_id': instance.first_name or instance.username,
            'full_name': self.get_full_name(instance),
            'mobile_number': clean_phone,
            'designation': instance.department or '',
            'email': instance.email or '',
            'is_staff': instance.is_staff,
            'is_active': instance.is_active,
            'is_super_admin': instance.is_super_admin,
            'created_at': instance.created_at.isoformat() if instance.created_at else None,
            'updated_at': instance.updated_at.isoformat() if instance.updated_at else None,
        }

    def validate_name_or_id(self, value):
        val = ' '.join(value.strip().split())
        if not val:
            raise serializers.ValidationError("Full Name or Employee ID is required.")
        return val

    def validate_mobile_number(self, value):
        formatted, digits = validate_indian_mobile(value)
        qs = AdminUser.objects.filter(
            Q(phone_number=formatted) | Q(phone_number__endswith=digits)
        )
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError("An administrator with this mobile number already exists.")
        return formatted

    def validate_designation(self, value):
        val = ' '.join(value.strip().split())
        if not val:
            raise serializers.ValidationError("Designation is required.")
        return val

    def validate_email(self, value):
        val = validate_optional_email_format(value)
        if not val:
            return None
        qs = AdminUser.objects.filter(email__iexact=val)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError("This Gmail address is already registered to another administrator.")
        return val

    def _build_unique_username(self, name_or_id, digits, exclude_id=None):
        clean_slug = re.sub(r'[^a-zA-Z0-9_]', '_', name_or_id).lower().strip('_')
        if not clean_slug:
            clean_slug = f"admin_{digits[-6:]}"
        username = clean_slug
        counter = 1
        while AdminUser.objects.filter(username__iexact=username).exclude(id=exclude_id).exists():
            username = f"{clean_slug}_{digits[-4:]}_{counter}"
            counter += 1
        return username, clean_slug

    def _build_fallback_email(self, clean_slug, digits, exclude_id=None):
        final_email = f"{clean_slug}_{digits[-4:]}@companypulse.admin"
        mail_counter = 1
        while AdminUser.objects.filter(email__iexact=final_email).exclude(id=exclude_id).exists():
            final_email = f"{clean_slug}_{digits[-4:]}_{mail_counter}@companypulse.admin"
            mail_counter += 1
        return final_email

    def create(self, validated_data):
        name_or_id = validated_data['name_or_id']
        norm_mobile = validated_data['mobile_number']
        digits = re.sub(r'\D', '', norm_mobile)[-10:]
        designation = validated_data['designation']
        email = validated_data.get('email')
        is_active = validated_data.get('is_active', True)

        username, clean_slug = self._build_unique_username(name_or_id, digits)
        final_email = email or self._build_fallback_email(clean_slug, digits)

        admin = AdminUser(
            username=username,
            first_name=name_or_id,
            email=final_email,
            phone_number=norm_mobile,
            department=designation,
            is_staff=True,
            is_superuser=True,
            is_super_admin=True,
            is_active=is_active,
        )
        admin.set_unusable_password()
        admin.save()
        return admin

    def update(self, instance, validated_data):
        name_or_id = validated_data.get('name_or_id', instance.first_name or instance.username)
        norm_mobile = validated_data.get('mobile_number', instance.phone_number)
        digits = re.sub(r'\D', '', norm_mobile or '')[-10:] or '0000'
        designation = validated_data.get('designation', instance.department)

        instance.first_name = name_or_id
        instance.phone_number = norm_mobile
        instance.department = designation
        if 'is_active' in validated_data:
            instance.is_active = validated_data['is_active']

        if 'email' in validated_data:
            if validated_data['email']:
                instance.email = validated_data['email']
            elif not instance.email or not instance.email.endswith('@companypulse.admin'):
                clean_slug = re.sub(r'[^a-zA-Z0-9_]', '_', name_or_id).lower().strip('_') or f"admin_{digits[-6:]}"
                instance.email = self._build_fallback_email(clean_slug, digits, exclude_id=instance.id)

        instance.is_staff = True
        instance.is_superuser = True
        instance.is_super_admin = True
        instance.save()
        return instance


class EmployeeSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source='department.name', read_only=True)
    employee_id = serializers.CharField(required=True, allow_blank=False, max_length=50)
    full_name = serializers.CharField(required=True, allow_blank=False, max_length=150)
    mobile_number = serializers.CharField(required=True, allow_blank=False, max_length=25)
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(), required=False, allow_null=True)
    designation = serializers.CharField(required=False, allow_blank=True, max_length=100, default='')
    email = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    joining_date = serializers.DateField(required=False, allow_null=True)

    class Meta:
        model = Employee
        fields = [
            'id', 'employee_id', 'full_name', 'mobile_number',
            'email', 'department', 'department_name', 'designation',
            'joining_date', 'is_active', 'created_at', 'updated_at'
        ]
        read_only_fields = ['created_at', 'updated_at']

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        if ret.get('mobile_number'):
            raw = str(ret['mobile_number']).strip()
            if raw.startswith('+91'):
                ret['mobile_number'] = raw[3:]
            elif raw.startswith('+'):
                ret['mobile_number'] = raw[1:]
        return ret

    def validate_employee_id(self, value):
        val = value.strip().upper()
        if not val:
            raise serializers.ValidationError("Employee ID is required.")
        qs = Employee.objects.filter(employee_id__iexact=val)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError("An employee with this Employee ID already exists.")
        return val

    def validate_full_name(self, value):
        val = ' '.join(value.strip().split())
        if not val:
            raise serializers.ValidationError("Full Name is required.")
        return val

    def validate_mobile_number(self, value):
        formatted, _ = validate_indian_mobile(value)
        qs = Employee.objects.filter(mobile_number=formatted)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError("An employee with this mobile number already exists.")
        return formatted

    def validate_designation(self, value):
        if not value:
            return ''
        val = ' '.join(value.strip().split())
        return val

    def validate_joining_date(self, value):
        if value is None:
            if self.instance and self.instance.joining_date:
                return self.instance.joining_date
            return timezone.localdate()
        return value

    def validate_email(self, value):
        val = validate_optional_email_format(value)
        if not val:
            return None
        qs = Employee.objects.filter(email__iexact=val)
        if self.instance:
            qs = qs.exclude(id=self.instance.id)
        if qs.exists():
            raise serializers.ValidationError("An employee with this email address already exists.")
        return val


class PollCategorySerializer(serializers.ModelSerializer):
    poll_count = serializers.SerializerMethodField()

    class Meta:
        model = PollCategory
        fields = ['id', 'name', 'description', 'color', 'poll_count']

    def get_poll_count(self, obj):
        return obj.polls.count()


class PollOptionSerializer(serializers.ModelSerializer):
    vote_count = serializers.SerializerMethodField()
    percentage = serializers.SerializerMethodField()

    class Meta:
        model = PollOption
        fields = ['id', 'poll', 'text', 'order', 'vote_count', 'percentage']
        read_only_fields = ['poll']

    def can_view(self, obj):
        request = self.context.get('request')
        if not request or not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, 'role', None) == 'admin':
            return True
        poll = getattr(obj, 'poll', None)
        if not poll:
            return False
        vis = poll.results_visibility
        if vis == 'admin_only':
            return False
        if vis == 'always':
            return True
        is_closed = (poll.status == 'closed') or (poll.end_datetime and timezone.now() >= poll.end_datetime)
        if vis == 'after_closing':
            return is_closed
        if vis == 'after_voting':
            if getattr(request.user, 'role', None) == 'employee':
                emp = request.user
                if poll.anonymous_voting:
                    voted = AnonymousParticipation.objects.filter(poll=poll, employee=emp).exists()
                else:
                    voted = Vote.objects.filter(poll=poll, employee=emp).exists()
                return voted or is_closed
        return False

    def get_vote_count(self, obj):
        if not self.can_view(obj):
            return 0
        return getattr(obj, 'calc_votes', obj.selections.count())

    def get_percentage(self, obj):
        if not self.can_view(obj):
            return 0.0
        total = getattr(obj, 'poll_total_votes', 0)
        if not total and hasattr(obj, 'poll') and obj.poll:
            total = VoteSelection.objects.filter(poll=obj.poll).count()
        count = self.get_vote_count(obj)
        if total and total > 0:
            return round((count / total) * 100, 1)
        return 0.0


class PollSerializer(serializers.ModelSerializer):
    description = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_color = serializers.CharField(source='category.color', read_only=True)
    options = PollOptionSerializer(many=True, required=False)
    targeted_departments = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)
    targeted_employees = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)
    target_department_names = serializers.SerializerMethodField()
    target_employee_ids = serializers.SerializerMethodField()
    has_voted = serializers.SerializerMethodField()
    my_selections = serializers.SerializerMethodField()
    total_votes = serializers.SerializerMethodField()
    participation_rate = serializers.SerializerMethodField()
    can_view_results = serializers.SerializerMethodField()
    rating_stats = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta:
        model = Poll
        fields = [
            'id', 'title', 'description', 'category', 'category_name', 'category_color',
            'cover_image', 'start_datetime', 'end_datetime', 'voting_type',
            'target_audience', 'anonymous_voting', 'allow_comments',
            'results_visibility', 'status', 'created_by', 'created_at',
            'updated_at', 'options', 'targeted_departments', 'targeted_employees',
            'target_department_names', 'target_employee_ids', 'has_voted', 'my_selections', 'total_votes',
            'participation_rate', 'can_view_results', 'rating_stats', 'comments_count'
        ]
        read_only_fields = ['created_by', 'created_at', 'updated_at']

    def get_target_department_names(self, obj):
        return list(obj.targets.filter(department__isnull=False).values_list('department__name', flat=True))

    def get_target_employee_ids(self, obj):
        return list(obj.targets.filter(employee__isnull=False).values_list('employee_id', flat=True))

    def get_comments_count(self, obj):
        return obj.comments.count()

    def get_has_voted(self, obj):
        request = self.context.get('request')
        if not request or not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, 'role', None) == 'employee':
            emp = request.user
            if obj.anonymous_voting:
                return AnonymousParticipation.objects.filter(poll=obj, employee=emp).exists()
            return Vote.objects.filter(poll=obj, employee=emp).exists()
        return False

    def get_my_selections(self, obj):
        request = self.context.get('request')
        if not request or not request.user or not request.user.is_authenticated:
            return []
        if getattr(request.user, 'role', None) == 'employee' and not obj.anonymous_voting:
            vote = Vote.objects.filter(poll=obj, employee=request.user).first()
            if vote:
                return list(vote.selections.values_list('option_id', flat=True))
        return []

    def get_total_votes(self, obj):
        if not self.get_can_view_results(obj):
            return 0
        if obj.anonymous_voting:
            return AnonymousParticipation.objects.filter(poll=obj).count()
        return Vote.objects.filter(poll=obj).count()

    def get_participation_rate(self, obj):
        if not self.get_can_view_results(obj):
            return 0.0
        total_eligible = self.get_eligible_count(obj)
        total_votes = self.get_total_votes(obj)
        if total_eligible > 0:
            return round((total_votes / total_eligible) * 100, 1)
        return 0.0

    def get_eligible_count(self, obj):
        return get_eligible_employees_queryset(obj).count()

    def get_can_view_results(self, obj):
        request = self.context.get('request')
        if not request or not request.user or not request.user.is_authenticated:
            return False
        if getattr(request.user, 'role', None) == 'admin':
            return True
        if getattr(request.user, 'role', None) == 'employee':
            vis = obj.results_visibility
            if vis == 'admin_only':
                return False
            if vis == 'always':
                return True
            is_closed = (obj.status == 'closed') or (obj.end_datetime and timezone.now() >= obj.end_datetime)
            if vis == 'after_closing':
                return is_closed
            if vis == 'after_voting':
                has_voted = self.get_has_voted(obj)
                return has_voted or is_closed
        return False

    def get_rating_stats(self, obj):
        if obj.voting_type != 'rating' or not self.get_can_view_results(obj):
            return None
        ratings = list(VoteSelection.objects.filter(poll=obj, rating_value__isnull=False).values_list('rating_value', flat=True))
        if not ratings:
            return {'average': 0.0, 'total': 0}
        return {
            'average': round(sum(ratings) / len(ratings), 1),
            'total': len(ratings)
        }

    def validate(self, data):
        start = data.get('start_datetime', getattr(self.instance, 'start_datetime', None))
        end = data.get('end_datetime', getattr(self.instance, 'end_datetime', None))

        if self.instance and self.instance.status == 'active':
            if 'start_datetime' in data:
                diff_seconds = abs((data['start_datetime'] - self.instance.start_datetime).total_seconds())
                if diff_seconds >= 1:
                    raise serializers.ValidationError({
                        'error': 'Start date and time cannot be changed because this poll is already active.'
                    })
                # Preserve exact original timestamp (including microseconds) on serialized round-trips
                data['start_datetime'] = self.instance.start_datetime
            if 'end_datetime' in data and data['end_datetime'] <= timezone.now():
                raise serializers.ValidationError({
                    'error': 'End date and time for an active poll must be in the future.'
                })

        if start and end and end <= start:
            raise serializers.ValidationError({
                'error': 'End date and time must be later than start date and time.'
            })

        target_type = data.get('voting_type', getattr(self.instance, 'voting_type', 'single_choice'))
        if 'options' in data and target_type in ('single_choice', 'multiple_choice', 'ranked_choice', 'yes_no'):
            trimmed = [o.get('text', '').strip() for o in (data.get('options') or []) if o.get('text', '').strip()]
            if len(trimmed) < 2:
                raise serializers.ValidationError({
                    'error': 'At least 2 non-empty choices are required for this poll type.'
                })
            if len({t.lower() for t in trimmed}) != len(trimmed):
                raise serializers.ValidationError({
                    'error': 'Duplicate poll options are not allowed.'
                })

        audience = data.get('target_audience', getattr(self.instance, 'target_audience', 'all'))
        if audience in ('selected_employees', 'excluded_employees') and (
            self.instance is None or 'target_audience' in data or 'targeted_employees' in data
        ):
            if 'targeted_employees' in data:
                candidate_emp_ids = list(dict.fromkeys(data['targeted_employees'] or []))
            elif self.instance and self.instance.target_audience == audience:
                candidate_emp_ids = list(
                    self.instance.targets.filter(employee__isnull=False).values_list('employee_id', flat=True)
                )
            else:
                candidate_emp_ids = []

            valid_emp_ids = list(
                Employee.objects.filter(id__in=candidate_emp_ids, is_active=True).values_list('id', flat=True)
            )
            if not valid_emp_ids:
                msg = (
                    'Please select at least one active employee under "Only Share With".'
                    if audience == 'selected_employees'
                    else 'Please select at least one active employee to restrict, or choose "All Employees".'
                )
                raise serializers.ValidationError({'error': msg})

            if audience == 'excluded_employees' and not Employee.objects.filter(is_active=True).exclude(id__in=valid_emp_ids).exists():
                raise serializers.ValidationError({
                    'error': 'Cannot restrict all active employees — at least one eligible employee must remain.'
                })
        return data

    def _apply_new_category_name(self, validated_data):
        """Resolve or create PollCategory from initial_data['new_category_name'] when provided."""
        new_category_name = self.initial_data.get('new_category_name')
        if new_category_name and isinstance(new_category_name, str) and new_category_name.strip():
            cat_obj, _ = PollCategory.objects.get_or_create(
                name=new_category_name.strip(),
                defaults={'color': '#3b82f6'}
            )
            validated_data['category'] = cat_obj

    def create(self, validated_data):
        options_data = validated_data.pop('options', [])
        dept_ids = validated_data.pop('targeted_departments', [])
        emp_ids = validated_data.pop('targeted_employees', [])

        self._apply_new_category_name(validated_data)

        request = self.context.get('request')
        if request and getattr(request.user, 'role', None) == 'admin':
            validated_data['created_by'] = request.user

        poll = Poll.objects.create(**validated_data)

        # Create options
        for idx, opt in enumerate(options_data):
            text = opt.get('text', '').strip()
            if text:
                PollOption.objects.create(poll=poll, text=text, order=idx + 1)

        # Create targets
        if poll.target_audience == 'department':
            for did in dict.fromkeys(dept_ids or []):
                PollTarget.objects.create(poll=poll, department_id=did)
        elif poll.target_audience in ('selected_employees', 'excluded_employees'):
            for eid in dict.fromkeys(emp_ids or []):
                if Employee.objects.filter(id=eid).exists():
                    PollTarget.objects.create(poll=poll, employee_id=eid)

        return poll

    def update(self, instance, validated_data):
        options_data = validated_data.pop('options', None)
        dept_ids = validated_data.pop('targeted_departments', None)
        emp_ids = validated_data.pop('targeted_employees', None)
        self._apply_new_category_name(validated_data)

        old_voting_type = instance.voting_type
        new_voting_type = validated_data.get('voting_type', old_voting_type)
        voting_type_changed = new_voting_type != old_voting_type

        existing_option_texts = [o.text.strip() for o in instance.options.order_by('order', 'id')]
        new_option_texts = (
            [opt.get('text', '').strip() for opt in options_data if opt.get('text', '').strip()]
            if options_data is not None
            else None
        )
        options_changed = (new_option_texts is not None and new_option_texts != existing_option_texts)

        reset_flag = self.initial_data.get('reset_votes', False)
        reset_requested = (reset_flag is True) or (str(reset_flag).lower() in ('true', '1'))
        should_reset_votes = voting_type_changed or options_changed or reset_requested

        if should_reset_votes:
            had_votes = (
                instance.votes.exists()
                or instance.anonymous_participations.exists()
                or instance.selections.exists()
            )
            if had_votes:
                VoteSelection.objects.filter(poll=instance).delete()
                Vote.objects.filter(poll=instance).delete()
                AnonymousParticipation.objects.filter(poll=instance).delete()
                request = self.context.get('request')
                AuditLog.objects.create(
                    action='RESET_POLL_VOTES_ON_EDIT',
                    user_type='admin',
                    actor_name=getattr(getattr(request, 'user', None), 'username', 'admin'),
                    target_model='Poll',
                    target_id=str(instance.id),
                    details={
                        'title': validated_data.get('title', instance.title),
                        'voting_type_changed': voting_type_changed,
                        'options_changed': options_changed,
                    }
                )

        if options_data is not None and (options_changed or voting_type_changed):
            instance.options.all().delete()
            for idx, opt in enumerate(options_data):
                text = opt.get('text', '').strip()
                if text:
                    PollOption.objects.create(poll=instance, text=text, order=idx + 1)
        elif voting_type_changed and new_voting_type == 'rating' and not instance.options.exists():
            PollOption.objects.create(poll=instance, text='Rating (1-10)', order=1)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        # Update targets based on effective target_audience
        if instance.target_audience == 'all':
            instance.targets.all().delete()
        elif dept_ids is not None and instance.target_audience == 'department':
            instance.targets.all().delete()
            for did in dict.fromkeys(dept_ids):
                PollTarget.objects.create(poll=instance, department_id=did)
        elif emp_ids is not None and instance.target_audience in ('selected_employees', 'excluded_employees'):
            instance.targets.all().delete()
            for eid in dict.fromkeys(emp_ids):
                if Employee.objects.filter(id=eid).exists():
                    PollTarget.objects.create(poll=instance, employee_id=eid)

        return instance


class PollCommentSerializer(serializers.ModelSerializer):
    class Meta:
        model = PollComment
        fields = ['id', 'poll', 'author_name', 'comment', 'is_anonymous', 'created_at']
        read_only_fields = ['author_name', 'created_at']


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'title', 'message', 'notification_type', 'link', 'is_read', 'created_at']


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = ['id', 'action', 'user_type', 'actor_name', 'target_model', 'target_id', 'details', 'timestamp']


class MovieShowtimeSerializer(serializers.ModelSerializer):
    booking_url = serializers.SerializerMethodField()

    class Meta:
        model = MovieShowtime
        fields = [
            'id', 'movie', 'theater_name', 'theater_area', 'is_non_cancellable',
            'has_m_ticket', 'has_food', 'show_date', 'time_label', 'format_label',
            'availability', 'bookmyshow_url', 'booking_url', 'display_order', 'updated_at',
        ]
        read_only_fields = ['booking_url', 'updated_at']

    def validate_bookmyshow_url(self, value):
        url = (value or '').strip()
        if not url:
            return ''
        if not re.match(r'^https://(?:in\.)?bookmyshow\.com/', url, flags=re.IGNORECASE):
            raise serializers.ValidationError(
                'BookMyShow URL must start with https://in.bookmyshow.com/'
            )
        return url

    def get_booking_url(self, obj):
        if obj.bookmyshow_url and re.match(r'^https://(?:in\.)?bookmyshow\.com/', obj.bookmyshow_url, flags=re.IGNORECASE):
            return obj.bookmyshow_url
        if obj.movie.bookmyshow_url and re.match(r'^https://(?:in\.)?bookmyshow\.com/', obj.movie.bookmyshow_url, flags=re.IGNORECASE):
            return obj.movie.bookmyshow_url
        primary_lang = (obj.movie.languages or '').split(',')[0].strip().lower()
        city_slug = re.sub(r'[^a-z0-9]+', '-', (obj.movie.city or 'erode').lower()).strip('-') or 'erode'
        base = f'https://in.bookmyshow.com/explore/movies-{city_slug}'
        if primary_lang in {'tamil', 'english', 'hindi', 'malayalam', 'telugu', 'kannada'}:
            return f'{base}?languages={primary_lang}'
        return base


class NowShowingMovieSerializer(serializers.ModelSerializer):
    booking_url = serializers.SerializerMethodField()
    showtimes = MovieShowtimeSerializer(many=True, read_only=True)
    theater_count = serializers.SerializerMethodField()

    class Meta:
        model = NowShowingMovie
        fields = [
            'id', 'title', 'city', 'languages', 'certification', 'rating', 'votes',
            'genres', 'runtime', 'poster_url', 'bookmyshow_url', 'booking_url',
            'is_promoted', 'is_active', 'display_order', 'theater_count', 'showtimes',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at', 'booking_url', 'showtimes', 'theater_count']

    def get_theater_count(self, obj):
        return obj.showtimes.values('theater_name').distinct().count()

    def validate_bookmyshow_url(self, value):
        url = (value or '').strip()
        if not url:
            return ''
        if not re.match(r'^https://(?:in\.)?bookmyshow\.com/', url, flags=re.IGNORECASE):
            raise serializers.ValidationError(
                'BookMyShow URL must start with https://in.bookmyshow.com/'
            )
        return url

    def validate_poster_url(self, value):
        url = (value or '').strip()
        if not url:
            return ''
        if not re.match(r'^https?://', url, flags=re.IGNORECASE):
            raise serializers.ValidationError(
                'Poster URL must start with https:// or http://'
            )
        return url

    def get_booking_url(self, obj):
        if obj.bookmyshow_url and re.match(r'^https://(?:in\.)?bookmyshow\.com/', obj.bookmyshow_url, flags=re.IGNORECASE):
            return obj.bookmyshow_url
        primary_lang = (obj.languages or '').split(',')[0].strip().lower()
        city_slug = re.sub(r'[^a-z0-9]+', '-', (obj.city or 'erode').lower()).strip('-') or 'erode'
        base = f'https://in.bookmyshow.com/explore/movies-{city_slug}'
        if primary_lang in {'tamil', 'english', 'hindi', 'malayalam', 'telugu', 'kannada'}:
            return f'{base}?languages={primary_lang}'
        return base
