from datetime import timedelta
from django.utils import timezone
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from core.models import (
    AdminUser, Employee, Department, PollCategory, Poll,
    PollOption, PollTarget, Vote, AnonymousParticipation,
    OTPVerification, VoteSelection, Notification
)
from core.auth import hash_otp


class CompanyPulseMasterWorkflowTests(APITestCase):

    def setUp(self):
        # 1. Setup Admin
        self.admin = AdminUser.objects.create_superuser(
            username='admin_test',
            email='admin@test.com',
            password='AdminTest@123'
        )

        # 2. Setup Departments & Categories
        self.dept_tech = Department.objects.create(name='Technology', code='TEC')
        self.dept_hr = Department.objects.create(name='Human Resources', code='HR')
        self.category = PollCategory.objects.create(name='Culture', color='#3b82f6')

        # 3. Setup Employees
        self.emp_tech = Employee.objects.create(
            employee_id='TEC001',
            full_name='Alice Smith',
            mobile_number='+919988776655',
            email='alice@test.com',
            department=self.dept_tech,
            is_active=True
        )

        self.emp_hr = Employee.objects.create(
            employee_id='HR001',
            full_name='Bob Jones',
            mobile_number='+919988776600',
            email='bob@test.com',
            department=self.dept_hr,
            is_active=True
        )

    # TEST 1: Admin login
    def test_admin_login_success(self):
        url = reverse('admin-login')
        res = self.client.post(url, {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)
        self.assertEqual(res.data['role'], 'admin')

    # TEST 2: Invalid admin login
    def test_admin_login_invalid(self):
        url = reverse('admin-login')
        res = self.client.post(url, {'username': 'admin_test', 'password': 'WrongPassword!'})
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    # TEST 3: Employee registration by admin & TEST 9: Duplicate mobile number prevention
    def test_employee_registration_and_duplicate_prevention(self):
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        token = login_res.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # Add new employee
        emp_data = {
            'employee_id': 'TEC002',
            'full_name': 'Charlie Brown',
            'mobile_number': '+919988776611',
            'email': 'charlie@test.com',
            'department': self.dept_tech.id,
            'designation': 'Software Engineer',
            'is_active': True,
        }
        res = self.client.post(reverse('employee-list'), emp_data)
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Try duplicate mobile
        dup_data = emp_data.copy()
        dup_data['employee_id'] = 'TEC003'
        res_dup = self.client.post(reverse('employee-list'), dup_data)
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

    # TEST 4: Employee login with correct name and mobile
    def test_employee_request_otp_success(self):
        url = reverse('employee-request-otp')
        res = self.client.post(url, {
            'full_name': 'alice smith',  # case-insensitive check
            'mobile_number': '+919988776655'
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('dev_otp', res.data)

    # TEST 5: Employee login with incorrect details
    def test_employee_request_otp_incorrect_details(self):
        url = reverse('employee-request-otp')
        res = self.client.post(url, {
            'full_name': 'Unknown Person',
            'mobile_number': '+910000000000'
        })
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    # TEST 6: Employee OTP verification
    def test_employee_otp_verification_success(self):
        req_res = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'Alice Smith',
            'mobile_number': '+919988776655'
        })
        otp = req_res.data['dev_otp']

        v_res = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': '+919988776655',
            'otp': otp
        })
        self.assertEqual(v_res.status_code, status.HTTP_200_OK)
        self.assertIn('access', v_res.data)
        self.assertEqual(v_res.data['role'], 'employee')
        self.assertEqual(v_res.data['employee']['employee_id'], 'TEC001')

    # TEST 7: Expired OTP
    def test_employee_otp_expired(self):
        now = timezone.now()
        OTPVerification.objects.create(
            mobile_number='+919988776655',
            otp_hash=hash_otp('123456', '+919988776655'),
            attempts=0,
            expires_at=now - timedelta(minutes=10)
        )
        res = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': '+919988776655',
            'otp': '123456'
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    # TEST 8: Inactive employee login
    def test_inactive_employee_cannot_request_otp(self):
        self.emp_tech.is_active = False
        self.emp_tech.save()

        res = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'Alice Smith',
            'mobile_number': '+919988776655'
        })
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    # TEST 10: Poll creation & TEST 11: Poll publication
    def test_poll_creation_and_publication(self):
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        token = login_res.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        now = timezone.now()
        poll_data = {
            'title': 'Test Workplace Poll',
            'description': 'Office setup survey',
            'category': self.category.id,
            'start_datetime': now.isoformat(),
            'end_datetime': (now + timedelta(days=5)).isoformat(),
            'voting_type': 'single_choice',
            'target_audience': 'all',
            'anonymous_voting': False,
            'status': 'draft',
            'options': [{'text': 'Option A'}, {'text': 'Option B'}]
        }
        res = self.client.post(reverse('poll-list'), poll_data, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        poll_id = res.data['id']

        pub_res = self.client.post(reverse('poll-publish', kwargs={'pk': poll_id}))
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data['status'], 'active')

    def test_draft_poll_activate_and_expired_end_datetime(self):
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        token = login_res.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        now = timezone.now()

        # Scenario 1: Creating a poll with end_datetime <= start_datetime is rejected
        invalid_create = self.client.post(reverse('poll-list'), {
            'title': 'Invalid Date Poll',
            'category': self.category.id,
            'start_datetime': (now + timedelta(days=2)).isoformat(),
            'end_datetime': (now + timedelta(days=1)).isoformat(),
            'voting_type': 'single_choice',
            'target_audience': 'all',
            'status': 'draft',
            'options': [{'text': 'Yes'}, {'text': 'No'}]
        }, format='json')
        self.assertEqual(invalid_create.status_code, status.HTTP_400_BAD_REQUEST)

        # Scenario 2: Draft poll whose end_datetime <= now cannot be published/activated
        expired_draft = Poll.objects.create(
            title='Expired Draft Poll',
            category=self.category,
            start_datetime=now - timedelta(days=2),
            end_datetime=now - timedelta(minutes=5),
            status='draft'
        )
        expired_res = self.client.post(reverse('poll-publish', kwargs={'pk': expired_draft.id}), format='json')
        self.assertEqual(expired_res.status_code, status.HTTP_400_BAD_REQUEST)
        expired_draft.refresh_from_db()
        self.assertEqual(expired_draft.status, 'draft')

        # Scenario 3: Draft poll with start_datetime >= end_datetime (invalid window) is rejected
        inverted_draft = Poll.objects.create(
            title='Inverted Window Draft',
            category=self.category,
            start_datetime=now + timedelta(days=3),
            end_datetime=now + timedelta(days=1),
            status='draft'
        )
        inverted_res = self.client.post(reverse('poll-publish', kwargs={'pk': inverted_draft.id}), format='json')
        self.assertEqual(inverted_res.status_code, status.HTTP_400_BAD_REQUEST)
        inverted_draft.refresh_from_db()
        self.assertEqual(inverted_draft.status, 'draft')

        # Scenario 4: Closed poll cannot be re-published via publish endpoint
        closed_poll = Poll.objects.create(
            title='Already Closed Poll',
            category=self.category,
            start_datetime=now - timedelta(days=2),
            end_datetime=now + timedelta(days=2),
            status='closed'
        )
        closed_res = self.client.post(reverse('poll-publish', kwargs={'pk': closed_poll.id}), format='json')
        self.assertEqual(closed_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Scenario 5: Draft poll with future start_datetime transitions to 'scheduled' and blocks early voting
        future_draft = Poll.objects.create(
            title='Future Start Draft Poll',
            category=self.category,
            start_datetime=now + timedelta(days=1),
            end_datetime=now + timedelta(days=5),
            voting_type='single_choice',
            target_audience='all',
            status='draft'
        )
        opt_f1 = PollOption.objects.create(poll=future_draft, text='Opt 1', order=1)
        PollOption.objects.create(poll=future_draft, text='Opt 2', order=2)

        sched_res = self.client.post(reverse('poll-publish', kwargs={'pk': future_draft.id}), format='json')
        self.assertEqual(sched_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sched_res.data['status'], 'scheduled')

        # Scenario 6: Draft poll already past start_datetime transitions immediately to 'active'
        started_draft = Poll.objects.create(
            title='Already Started Draft Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=5),
            voting_type='single_choice',
            target_audience='all',
            status='draft'
        )
        opt_a1 = PollOption.objects.create(poll=started_draft, text='Choice A', order=1)
        PollOption.objects.create(poll=started_draft, text='Choice B', order=2)

        active_res = self.client.post(reverse('poll-publish', kwargs={'pk': started_draft.id}), format='json')
        self.assertEqual(active_res.status_code, status.HTTP_200_OK)
        self.assertEqual(active_res.data['status'], 'active')

        # Employee verifies visibility & voting behavior for scheduled vs active polls
        req_emp = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_emp = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_emp.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_emp.data["access"]}')

        emp_polls_res = self.client.get(reverse('poll-list')).data
        emp_polls = emp_polls_res.get('results', emp_polls_res) if isinstance(emp_polls_res, dict) else emp_polls_res
        self.assertTrue(any(p['id'] == started_draft.id for p in emp_polls))
        self.assertFalse(any(p['id'] == future_draft.id for p in emp_polls))

        early_vote = self.client.post(reverse('poll-vote', kwargs={'pk': future_draft.id}), {'option_ids': [opt_f1.id]}, format='json')
        self.assertEqual(early_vote.status_code, status.HTTP_404_NOT_FOUND)

        active_vote = self.client.post(reverse('poll-vote', kwargs={'pk': started_draft.id}), {'option_ids': [opt_a1.id]}, format='json')
        self.assertEqual(active_vote.status_code, status.HTTP_201_CREATED)

        # Scenario 7: Once scheduled poll start_datetime passes, querying polls auto-promotes it to 'active'
        future_draft.start_datetime = timezone.now() - timedelta(seconds=10)
        future_draft.save(update_fields=['start_datetime'])
        promoted_list = self.client.get(reverse('poll-list')).data
        promoted_polls = promoted_list.get('results', promoted_list) if isinstance(promoted_list, dict) else promoted_list
        self.assertTrue(any(p['id'] == future_draft.id and p['status'] == 'active' for p in promoted_polls))

    def test_active_poll_edit_restrictions(self):
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login_res.data["access"]}')

        now = timezone.now()
        original_start = now - timedelta(hours=2)
        original_end = now + timedelta(days=3)

        active_poll = Poll.objects.create(
            title='Active Poll To Restrict',
            description='Initial desc',
            category=self.category,
            start_datetime=original_start,
            end_datetime=original_end,
            voting_type='single_choice',
            target_audience='all',
            status='active'
        )
        PollOption.objects.create(poll=active_poll, text='Opt 1', order=1)
        PollOption.objects.create(poll=active_poll, text='Opt 2', order=2)

        # Fetch serialized poll (simulates frontend Edit Modal initial state)
        detail_res = self.client.get(reverse('poll-detail', kwargs={'pk': active_poll.id}))
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        serialized_start = detail_res.data['start_datetime']

        # Scenario A: Attempting to change start_datetime on an active poll is blocked (400)
        bad_start_res = self.client.put(reverse('poll-detail', kwargs={'pk': active_poll.id}), {
            'title': 'Active Poll Updated',
            'description': 'Initial desc',
            'voting_type': 'single_choice',
            'start_datetime': (original_start + timedelta(minutes=10)).isoformat(),
            'end_datetime': (original_end + timedelta(days=1)).isoformat(),
            'results_visibility': 'always',
        }, format='json')
        self.assertEqual(bad_start_res.status_code, status.HTTP_400_BAD_REQUEST)
        active_poll.refresh_from_db()
        self.assertEqual(active_poll.start_datetime, original_start)
        self.assertEqual(active_poll.title, 'Active Poll To Restrict')

        # Scenario B: Attempting to set active poll end_datetime into the past is blocked (400)
        past_end_res = self.client.put(reverse('poll-detail', kwargs={'pk': active_poll.id}), {
            'title': 'Active Poll Updated',
            'description': 'Initial desc',
            'voting_type': 'single_choice',
            'start_datetime': serialized_start,
            'end_datetime': (now - timedelta(minutes=5)).isoformat(),
            'results_visibility': 'always',
        }, format='json')
        self.assertEqual(past_end_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Scenario C: Editing title & extending end_datetime while keeping start_datetime unchanged succeeds (200)
        new_end = original_end + timedelta(days=2)
        valid_active_edit = self.client.put(reverse('poll-detail', kwargs={'pk': active_poll.id}), {
            'title': 'Active Poll Renamed',
            'description': 'Extended deadline',
            'voting_type': 'single_choice',
            'start_datetime': serialized_start,
            'end_datetime': new_end.isoformat(),
            'results_visibility': 'always',
        }, format='json')
        self.assertEqual(valid_active_edit.status_code, status.HTTP_200_OK)
        active_poll.refresh_from_db()
        self.assertEqual(active_poll.title, 'Active Poll Renamed')
        self.assertEqual(active_poll.start_datetime, original_start)

        # Scenario D: Draft and Scheduled polls still allow modifying start_datetime
        draft_poll = Poll.objects.create(
            title='Draft Poll Editable Start',
            category=self.category,
            start_datetime=now + timedelta(days=1),
            end_datetime=now + timedelta(days=5),
            voting_type='single_choice',
            target_audience='all',
            status='draft'
        )
        new_draft_start = now + timedelta(days=2)
        draft_edit = self.client.put(reverse('poll-detail', kwargs={'pk': draft_poll.id}), {
            'title': 'Draft Poll Editable Start',
            'description': '',
            'voting_type': 'single_choice',
            'start_datetime': new_draft_start.isoformat(),
            'end_datetime': (now + timedelta(days=6)).isoformat(),
            'results_visibility': 'always',
        }, format='json')
        self.assertEqual(draft_edit.status_code, status.HTTP_200_OK)
        draft_poll.refresh_from_db()
        self.assertEqual(draft_poll.start_datetime, new_draft_start)

    # TEST 12: Employee poll visibility (Targeting verification)
    def test_employee_poll_targeting_visibility(self):
        now = timezone.now()
        # Create a poll targeted strictly to Technology department
        poll_tech_only = Poll.objects.create(
            title='Tech Architecture Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            target_audience='department',
            status='active'
        )
        PollTarget.objects.create(poll=poll_tech_only, department=self.dept_tech)

        # Authenticate Tech employee (Alice) -> Should see this poll
        req_res1 = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_res1 = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_res1.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res1.data["access"]}')

        tech_res = self.client.get(reverse('poll-list')).data
        tech_polls = tech_res.get('results', tech_res) if isinstance(tech_res, dict) else tech_res
        self.assertTrue(any(p['id'] == poll_tech_only.id for p in tech_polls))

        # Authenticate HR employee (Bob) -> Should NOT see this poll
        req_res2 = self.client.post(reverse('employee-request-otp'), {'full_name': 'Bob Jones', 'mobile_number': '+919988776600'})
        v_res2 = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776600', 'otp': req_res2.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res2.data["access"]}')

        hr_res = self.client.get(reverse('poll-list')).data
        hr_polls = hr_res.get('results', hr_res) if isinstance(hr_res, dict) else hr_res
        self.assertFalse(any(p['id'] == poll_tech_only.id for p in hr_polls))

    # TEST 13: Successful voting, TEST 14: Duplicate prevention, TEST 16: Anonymous privacy
    def test_voting_flow_and_duplicate_prevention_anonymous(self):
        now = timezone.now()
        poll = Poll.objects.create(
            title='Anonymous Feedback',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            anonymous_voting=True,
            status='active'
        )
        opt1 = PollOption.objects.create(poll=poll, text='Yes', order=1)
        opt2 = PollOption.objects.create(poll=poll, text='No', order=2)

        # Authenticate employee
        req_res = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_res = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_res.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res.data["access"]}')

        # Vote
        vote_res = self.client.post(
            reverse('poll-vote', kwargs={'pk': poll.id}),
            {'option_ids': [opt1.id]},
            format='json'
        )
        self.assertEqual(vote_res.status_code, status.HTTP_201_CREATED)

        # Anonymity check: AnonymousParticipation exists, Vote is empty
        self.assertTrue(AnonymousParticipation.objects.filter(poll=poll, employee=self.emp_tech).exists())
        self.assertFalse(Vote.objects.filter(poll=poll, employee=self.emp_tech).exists())

        # Duplicate vote attempt
        dup_res = self.client.post(
            reverse('poll-vote', kwargs={'pk': poll.id}),
            {'option_ids': [opt2.id]},
            format='json'
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('already voted', dup_res.data['error'])

    # TEST 15: Poll closing validation
    def test_cannot_vote_in_closed_poll(self):
        now = timezone.now()
        poll = Poll.objects.create(
            title='Closed Poll',
            category=self.category,
            start_datetime=now - timedelta(days=5),
            end_datetime=now - timedelta(days=1),
            voting_type='single_choice',
            target_audience='all',
            status='closed'
        )
        opt = PollOption.objects.create(poll=poll, text='Opt', order=1)

        req_res = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_res = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_res.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res.data["access"]}')

        vote_res = self.client.post(reverse('poll-vote', kwargs={'pk': poll.id}), {'option_ids': [opt.id]}, format='json')
        self.assertEqual(vote_res.status_code, status.HTTP_400_BAD_REQUEST)

    # TEST 17: Analytics accuracy
    def test_analytics_dashboard_metrics(self):
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login_res.data["access"]}')

        res = self.client.get(reverse('analytics-dashboard'))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['total_employees'], 2)
        self.assertEqual(res.data['active_employees'], 2)
        self.assertIn('overall_participation', res.data)

    # TEST 19: Role and API permissions
    def test_employee_cannot_manage_employees(self):
        req_res = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_res = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_res.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res.data["access"]}')

        # Employee tries to hit employee list (Admin only)
        res = self.client.get(reverse('employee-list'))
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # TEST 20: Results are restricted strictly to Admin
    def test_results_restricted_to_admin_only(self):
        now = timezone.now()
        poll = Poll.objects.create(
            title='Confidential Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            status='active'
        )
        PollOption.objects.create(poll=poll, text='Opt A', order=1)

        # 1. Employee tries to view results -> 403 Forbidden
        req_res = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_res = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_res.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res.data["access"]}')

        emp_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(emp_res.status_code, status.HTTP_403_FORBIDDEN)

        # 2. Admin views results -> 200 OK
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login_res.data["access"]}')

        admin_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(admin_res.status_code, status.HTTP_200_OK)

    # TEST 21: Admin resets employee vote allowing re-submission
    def test_admin_can_reset_vote_and_employee_can_resubmit(self):
        now = timezone.now()
        poll = Poll.objects.create(
            title='Resubmit Poll Test',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            status='active'
        )
        opt1 = PollOption.objects.create(poll=poll, text='First Choice', order=1)
        opt2 = PollOption.objects.create(poll=poll, text='Second Choice', order=2)

        # 1. Employee votes for Option 1
        req_res = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_res = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_res.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res.data["access"]}')

        vote_res = self.client.post(reverse('poll-vote', kwargs={'pk': poll.id}), {'option_ids': [opt1.id]}, format='json')
        self.assertEqual(vote_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Vote.objects.filter(poll=poll, employee=self.emp_tech).exists())

        # 2. Admin resets employee's vote
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login_res.data["access"]}')

        reset_res = self.client.post(
            reverse('poll-reset-vote', kwargs={'pk': poll.id}),
            {'employee_id': self.emp_tech.id},
            format='json'
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)

        # Verify prior record is deleted
        self.assertFalse(Vote.objects.filter(poll=poll, employee=self.emp_tech).exists())
        self.assertFalse(VoteSelection.objects.filter(poll=poll).exists())

        # 3. Employee can now re-submit their vote (choose Option 2)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res.data["access"]}')
        revote_res = self.client.post(reverse('poll-vote', kwargs={'pk': poll.id}), {'option_ids': [opt2.id]}, format='json')
        self.assertEqual(revote_res.status_code, status.HTTP_201_CREATED)

        # Verify new vote is saved with Option 2
        new_vote = Vote.objects.get(poll=poll, employee=self.emp_tech)
        self.assertEqual(new_vote.selections.first().option, opt2)

    # TEST 22: Results visibility settings (always, after_voting, after_closing, admin_only)
    def test_results_visibility_matrix(self):
        now = timezone.now()
        
        # 1. 'always' - employee can view results without voting
        poll_always = Poll.objects.create(
            title='Always Visible Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            results_visibility='always',
            status='active'
        )
        opt_a = PollOption.objects.create(poll=poll_always, text='Alpha', order=1)
        opt_b = PollOption.objects.create(poll=poll_always, text='Beta', order=2)

        req_res = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        v_res = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_res.data['dev_otp']})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {v_res.data["access"]}')

        res_always = self.client.get(reverse('poll-results', kwargs={'pk': poll_always.id}))
        self.assertEqual(res_always.status_code, status.HTTP_200_OK)

        # 2. 'after_voting' - 403 before voting, 200 after voting
        poll_after_vote = Poll.objects.create(
            title='After Voting Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            results_visibility='after_voting',
            status='active'
        )
        opt_v1 = PollOption.objects.create(poll=poll_after_vote, text='V1', order=1)
        opt_v2 = PollOption.objects.create(poll=poll_after_vote, text='V2', order=2)

        res_before = self.client.get(reverse('poll-results', kwargs={'pk': poll_after_vote.id}))
        self.assertEqual(res_before.status_code, status.HTTP_403_FORBIDDEN)

        self.client.post(reverse('poll-vote', kwargs={'pk': poll_after_vote.id}), {'option_ids': [opt_v1.id]}, format='json')
        res_after = self.client.get(reverse('poll-results', kwargs={'pk': poll_after_vote.id}))
        self.assertEqual(res_after.status_code, status.HTTP_200_OK)

        # 3. 'after_closing' - 403 while active (even if voted), 200 when closed
        poll_closing = Poll.objects.create(
            title='After Closing Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=2),
            end_datetime=now + timedelta(days=1),
            voting_type='single_choice',
            target_audience='all',
            results_visibility='after_closing',
            status='active'
        )
        opt_c1 = PollOption.objects.create(poll=poll_closing, text='C1', order=1)
        self.client.post(reverse('poll-vote', kwargs={'pk': poll_closing.id}), {'option_ids': [opt_c1.id]}, format='json')
        
        res_closing_active = self.client.get(reverse('poll-results', kwargs={'pk': poll_closing.id}))
        self.assertEqual(res_closing_active.status_code, status.HTTP_403_FORBIDDEN)

        # Now close the poll
        poll_closing.status = 'closed'
        poll_closing.save()
        res_closing_closed = self.client.get(reverse('poll-results', kwargs={'pk': poll_closing.id}))
        self.assertEqual(res_closing_closed.status_code, status.HTTP_200_OK)

        # 4. 'admin_only' - 403 for employee even after voting and when closed
        poll_admin_only = Poll.objects.create(
            title='Admin Only Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=2),
            end_datetime=now - timedelta(hours=1),
            voting_type='single_choice',
            target_audience='all',
            results_visibility='admin_only',
            status='closed'
        )
        res_admin_only = self.client.get(reverse('poll-results', kwargs={'pk': poll_admin_only.id}))
        self.assertEqual(res_admin_only.status_code, status.HTTP_403_FORBIDDEN)

    # TEST 23: Direct employee identification login when OTP verification is disabled
    def test_direct_employee_identification_login_without_otp(self):
        # Submit identification
        res = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'Alice Smith',
            'mobile_number': '+919988776655'
        })
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        # Direct access token provided without needing OTP verification
        self.assertIn('access', res.data)
        self.assertIn('refresh', res.data)
        self.assertEqual(res.data.get('otp_required'), False)
        self.assertEqual(res.data.get('employee', {}).get('employee_id'), self.emp_tech.employee_id)

    def test_poll_results_winning_vs_leading_choice(self):
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login_res.data["access"]}')

        now = timezone.now()
        poll = Poll.objects.create(
            title='Movie Outing Tie Test',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            status='active'
        )
        opt_a = PollOption.objects.create(poll=poll, text='Captain Prabhakaran', order=1)
        opt_b = PollOption.objects.create(poll=poll, text='Senthoora Poove', order=2)
        opt_c = PollOption.objects.create(poll=poll, text='Pulikesi', order=3)

        # Scenario 1: Zero votes -> no winner and no leaders
        zero_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(zero_res.status_code, status.HTTP_200_OK)
        self.assertIsNone(zero_res.data['winner'])
        self.assertEqual(zero_res.data['leaders'], [])
        self.assertFalse(zero_res.data['is_tie'])

        # Scenario 2: Single highest choice -> Winning Choice (not a tie)
        v1 = Vote.objects.create(poll=poll, employee=self.emp_tech)
        VoteSelection.objects.create(poll=poll, vote=v1, option=opt_a)
        single_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(single_res.status_code, status.HTTP_200_OK)
        self.assertFalse(single_res.data['is_tie'])
        self.assertEqual(single_res.data['winner']['id'], opt_a.id)
        self.assertEqual([l['text'] for l in single_res.data['leaders']], ['Captain Prabhakaran'])

        # Scenario 3: Tie between 2 choices (1 vs 1, 3rd option 0) -> Leading Choice with both names
        v2 = Vote.objects.create(poll=poll, employee=self.emp_hr)
        VoteSelection.objects.create(poll=poll, vote=v2, option=opt_b)
        tie_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(tie_res.status_code, status.HTTP_200_OK)
        self.assertTrue(tie_res.data['is_tie'])
        self.assertIsNone(tie_res.data['winner'])
        self.assertEqual(
            [l['text'] for l in tie_res.data['leaders']],
            ['Captain Prabhakaran', 'Senthoora Poove']
        )

        # Scenario 4: Tie broken by third employee voting for opt_b -> opt_b becomes sole Winning Choice
        emp3 = Employee.objects.create(
            employee_id='EMP003',
            full_name='Carol Lee',
            mobile_number='+919988776611',
            department=self.dept_tech
        )
        v3 = Vote.objects.create(poll=poll, employee=emp3)
        VoteSelection.objects.create(poll=poll, vote=v3, option=opt_b)
        resolved_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(resolved_res.status_code, status.HTTP_200_OK)
        self.assertFalse(resolved_res.data['is_tie'])
        self.assertEqual(resolved_res.data['winner']['id'], opt_b.id)
        self.assertEqual([l['text'] for l in resolved_res.data['leaders']], ['Senthoora Poove'])

        # Scenario 5: 3-way tie (opt_c catches up to 2? Need emp4 & emp5)
        emp4 = Employee.objects.create(employee_id='EMP004', full_name='Dan Kim', mobile_number='+919988776622', department=self.dept_tech)
        emp5 = Employee.objects.create(employee_id='EMP005', full_name='Eva Roy', mobile_number='+919988776633', department=self.dept_hr)
        emp6 = Employee.objects.create(employee_id='EMP006', full_name='Fay Lin', mobile_number='+919988776644', department=self.dept_hr)
        VoteSelection.objects.create(poll=poll, vote=Vote.objects.create(poll=poll, employee=emp4), option=opt_a)
        VoteSelection.objects.create(poll=poll, vote=Vote.objects.create(poll=poll, employee=emp5), option=opt_c)
        VoteSelection.objects.create(poll=poll, vote=Vote.objects.create(poll=poll, employee=emp6), option=opt_c)
        three_way_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertTrue(three_way_res.data['is_tie'])
        self.assertIsNone(three_way_res.data['winner'])
        self.assertEqual(len(three_way_res.data['leaders']), 3)

    def test_employee_registration_and_edit_validations(self):
        login_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {login_res.data["access"]}')

        # Scenario 1: Register employee with optional joining_date=None and email=None succeeds
        create_res = self.client.post(reverse('employee-list'), {
            'employee_id': 'emp931',
            'full_name': '  Rahul   Sharma ',
            'mobile_number': '+919876543210',
            'email': None,
            'joining_date': None,
            'is_active': True,
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data['employee_id'], 'EMP931')
        self.assertEqual(create_res.data['full_name'], 'Rahul Sharma')
        self.assertIsNotNone(create_res.data['joining_date'])

        # Scenario 2: Invalid mobile number rejected (400)
        bad_mobile = self.client.post(reverse('employee-list'), {
            'employee_id': 'EMP932',
            'full_name': 'Bad Mobile',
            'mobile_number': '+911234567890',
            'is_active': True,
        }, format='json')
        self.assertEqual(bad_mobile.status_code, status.HTTP_400_BAD_REQUEST)

        # Scenario 3: Duplicate employee_id or mobile_number rejected (400)
        dup_id = self.client.post(reverse('employee-list'), {
            'employee_id': 'EMP931',
            'full_name': 'Dup User',
            'mobile_number': '+919876543211',
            'is_active': True,
        }, format='json')
        self.assertEqual(dup_id.status_code, status.HTTP_400_BAD_REQUEST)

        # Scenario 4: Edit existing employee with cleared joining_date and valid email succeeds
        emp_id = create_res.data['id']
        edit_res = self.client.put(reverse('employee-detail', kwargs={'pk': emp_id}), {
            'employee_id': 'EMP931',
            'full_name': 'Rahul Sharma',
            'mobile_number': '+919876543210',
            'email': 'rahul.sharma@gmail.com',
            'joining_date': None,
            'is_active': False,
        }, format='json')
        self.assertEqual(edit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(edit_res.data['email'], 'rahul.sharma@gmail.com')
        self.assertFalse(edit_res.data['is_active'])

        # Scenario 5: Employee list filters strictly by active vs inactive status
        all_res = self.client.get(reverse('employee-list'))
        all_rows = all_res.data.get('results', all_res.data) if isinstance(all_res.data, dict) else all_res.data
        self.assertEqual(len(all_rows), 3)

        active_res = self.client.get(reverse('employee-list'), {'is_active': 'true'})
        active_rows = active_res.data.get('results', active_res.data) if isinstance(active_res.data, dict) else active_res.data
        self.assertTrue(len(active_rows) == 2 and all(r['is_active'] for r in active_rows))

        inactive_res = self.client.get(reverse('employee-list'), {'is_active': 'false'})
        inactive_rows = inactive_res.data.get('results', inactive_res.data) if isinstance(inactive_res.data, dict) else inactive_res.data
        self.assertTrue(len(inactive_rows) == 1 and all(not r['is_active'] for r in inactive_rows))

        upper_active_res = self.client.get(reverse('employee-list'), {'is_active': 'True'})
        upper_rows = upper_active_res.data.get('results', upper_active_res.data) if isinstance(upper_active_res.data, dict) else upper_active_res.data
        self.assertEqual(len(upper_rows), 2)

    def test_edit_voted_active_poll_and_resubmit_scenarios(self):
        now = timezone.now()
        poll = Poll.objects.create(
            title='Team Outing Lunch',
            description='Pick a restaurant',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            status='active'
        )
        opt_taj = PollOption.objects.create(poll=poll, text='Taj Restaurant', order=1)
        PollOption.objects.create(poll=poll, text='Marina Hotel', order=2)

        # Employee Alice votes for Taj Restaurant
        req_emp = self.client.post(reverse('employee-request-otp'), {'full_name': 'Alice Smith', 'mobile_number': '+919988776655'})
        emp_token = self.client.post(reverse('employee-verify-otp'), {'mobile_number': '+919988776655', 'otp': req_emp.data['dev_otp']}).data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {emp_token}')
        vote1 = self.client.post(reverse('poll-vote', kwargs={'pk': poll.id}), {'option_ids': [opt_taj.id]}, format='json')
        self.assertEqual(vote1.status_code, status.HTTP_201_CREATED)

        # Admin logs in and reads serialized start_datetime
        admin_token = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'}).data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        serialized_start = self.client.get(reverse('poll-detail', kwargs={'pk': poll.id})).data['start_datetime']

        # Scenario 1: Duplicate or < 2 options rejected without wiping votes
        bad_dup = self.client.put(reverse('poll-detail', kwargs={'pk': poll.id}), {
            'title': 'Team Outing Lunch',
            'description': 'Pick a restaurant',
            'voting_type': 'single_choice',
            'start_datetime': serialized_start,
            'end_datetime': (now + timedelta(days=2)).isoformat(),
            'results_visibility': 'always',
            'options': [{'text': 'Taj Restaurant'}, {'text': 'taj restaurant'}],
        }, format='json')
        self.assertEqual(bad_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Vote.objects.filter(poll=poll).count(), 1)

        # Scenario 2: Non-structural edit (title/description only) keeps existing votes intact
        title_edit = self.client.put(reverse('poll-detail', kwargs={'pk': poll.id}), {
            'title': 'Team Outing Lunch Updated',
            'description': 'Updated desc',
            'voting_type': 'single_choice',
            'start_datetime': serialized_start,
            'end_datetime': (now + timedelta(days=3)).isoformat(),
            'results_visibility': 'always',
            'reset_votes': False,
            'options': [{'text': 'Taj Restaurant'}, {'text': 'Marina Hotel'}],
        }, format='json')
        self.assertEqual(title_edit.status_code, status.HTTP_200_OK)
        self.assertEqual(Vote.objects.filter(poll=poll).count(), 1)

        # Scenario 3: Editing options & voting_type clears prior votes so Alice can resubmit fresh
        struct_edit = self.client.put(reverse('poll-detail', kwargs={'pk': poll.id}), {
            'title': 'Team Outing Lunch Updated',
            'description': 'Updated options',
            'voting_type': 'multiple_choice',
            'start_datetime': serialized_start,
            'end_datetime': (now + timedelta(days=3)).isoformat(),
            'results_visibility': 'always',
            'options': [{'text': 'Taj Restaurant'}, {'text': 'Marina Hotel'}, {'text': 'Thindal Punjabi'}],
        }, format='json')
        self.assertEqual(struct_edit.status_code, status.HTTP_200_OK)
        self.assertEqual(struct_edit.data['voting_type'], 'multiple_choice')
        self.assertEqual(Vote.objects.filter(poll=poll).count(), 0)
        self.assertEqual(VoteSelection.objects.filter(poll=poll).count(), 0)

        # Alice can now re-submit her vote with multiple options including the new option
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {emp_token}')
        new_opts = {o.text: o.id for o in poll.options.all()}
        resubmit_vote = self.client.post(
            reverse('poll-vote', kwargs={'pk': poll.id}),
            {'option_ids': [new_opts['Marina Hotel'], new_opts['Thindal Punjabi']]},
            format='json'
        )
        self.assertEqual(resubmit_vote.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Vote.objects.filter(poll=poll, employee=self.emp_tech).count(), 1)
        self.assertEqual(VoteSelection.objects.filter(poll=poll).count(), 2)

        # Scenario 4: Anonymous poll structural edit clears AnonymousParticipation so user can re-submit
        anon_poll = Poll.objects.create(
            title='Anon Voted Active Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            anonymous_voting=True,
            status='active'
        )
        ao1 = PollOption.objects.create(poll=anon_poll, text='Alpha', order=1)
        PollOption.objects.create(poll=anon_poll, text='Beta', order=2)
        self.client.post(reverse('poll-vote', kwargs={'pk': anon_poll.id}), {'option_ids': [ao1.id]}, format='json')
        self.assertEqual(AnonymousParticipation.objects.filter(poll=anon_poll).count(), 1)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        anon_start = self.client.get(reverse('poll-detail', kwargs={'pk': anon_poll.id})).data['start_datetime']
        anon_edit = self.client.put(reverse('poll-detail', kwargs={'pk': anon_poll.id}), {
            'title': 'Anon Voted Active Poll',
            'description': '',
            'voting_type': 'single_choice',
            'start_datetime': anon_start,
            'end_datetime': (now + timedelta(days=2)).isoformat(),
            'results_visibility': 'always',
            'options': [{'text': 'Alpha'}, {'text': 'Gamma'}],
        }, format='json')
        self.assertEqual(anon_edit.status_code, status.HTTP_200_OK)
        self.assertEqual(AnonymousParticipation.objects.filter(poll=anon_poll).count(), 0)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {emp_token}')
        gamma = anon_poll.options.get(text='Gamma')
        anon_revote = self.client.post(reverse('poll-vote', kwargs={'pk': anon_poll.id}), {'option_ids': [gamma.id]}, format='json')
        self.assertEqual(anon_revote.status_code, status.HTTP_201_CREATED)

    def test_poll_results_remaining_voters_and_last_login(self):
        # Create additional employees: one more active in Tech (who won't login), one inactive in Tech
        emp_tech_no_login = Employee.objects.create(
            employee_id='TEC009',
            full_name='No Login User',
            mobile_number='+919988776699',
            email='nologin@test.com',
            department=self.dept_tech,
            is_active=True
        )
        Employee.objects.create(
            employee_id='TEC010',
            full_name='Inactive Tech User',
            mobile_number='+919988776688',
            email='inactive@test.com',
            department=self.dept_tech,
            is_active=False
        )

        # Log in self.emp_tech via OTP so EMPLOYEE_LOGIN AuditLog is recorded
        req_res = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'Alice Smith',
            'mobile_number': '+919988776655'
        })
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)
        v_res = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': '+919988776655',
            'otp': req_res.data['dev_otp']
        })
        self.assertEqual(v_res.status_code, status.HTTP_200_OK)
        emp_token = v_res.data['access']

        admin_res = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        admin_token = admin_res.data['access']

        # Scenario 1 & 2: All-audience poll where emp_tech votes, emp_hr + emp_tech_no_login remain, inactive excluded
        now = timezone.now()
        poll = Poll.objects.create(
            title='Remaining Voters Check',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            results_visibility='always',
            status='active'
        )
        opt_a = PollOption.objects.create(poll=poll, text='Option A', order=1)
        PollOption.objects.create(poll=poll, text='Option B', order=2)

        # Before voting, emp_tech is in remaining_voters WITH a non-null last_login
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        res_before = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(res_before.status_code, status.HTTP_200_OK)
        rem_before = {r['employee_id']: r for r in res_before.data['remaining_voters']}
        self.assertIn('TEC001', rem_before)
        self.assertIsNotNone(rem_before['TEC001']['last_login'])
        self.assertEqual(rem_before['TEC001']['status'], 'Active')
        self.assertTrue(rem_before['TEC001']['is_active'])
        self.assertIn('TEC009', rem_before)
        self.assertIsNone(rem_before['TEC009']['last_login'])
        self.assertIn('HR001', rem_before)
        self.assertNotIn('TEC010', rem_before)  # inactive employee excluded

        # emp_tech votes -> removed from remaining_voters
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {emp_token}')
        vote_res = self.client.post(reverse('poll-vote', kwargs={'pk': poll.id}), {'option_ids': [opt_a.id]}, format='json')
        self.assertEqual(vote_res.status_code, status.HTTP_201_CREATED)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        res_after = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        rem_ids_after = {r['employee_id'] for r in res_after.data['remaining_voters']}
        self.assertNotIn('TEC001', rem_ids_after)
        self.assertEqual(rem_ids_after, {'TEC009', 'HR001'})

        # Scenario 3: Department-targeted poll filters remaining_voters to targeted department only
        dept_poll = Poll.objects.create(
            title='Tech Only Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='department',
            status='active'
        )
        PollOption.objects.create(poll=dept_poll, text='Yes', order=1)
        PollOption.objects.create(poll=dept_poll, text='No', order=2)
        PollTarget.objects.create(poll=dept_poll, department=self.dept_tech)

        dept_res = self.client.get(reverse('poll-results', kwargs={'pk': dept_poll.id}))
        dept_rem_ids = {r['employee_id'] for r in dept_res.data['remaining_voters']}
        self.assertEqual(dept_rem_ids, {'TEC001', emp_tech_no_login.employee_id})
        self.assertNotIn('HR001', dept_rem_ids)

        # Scenario 4: Admin reset-vote brings voter back into remaining_voters
        reset_res = self.client.post(
            reverse('poll-reset-vote', kwargs={'pk': poll.id}),
            {'employee_id': self.emp_tech.id},
            format='json'
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)
        res_after_reset = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        rem_ids_reset = {r['employee_id'] for r in res_after_reset.data['remaining_voters']}
        self.assertIn('TEC001', rem_ids_reset)

        # Scenario 5: Non-admin employee cannot view remaining_voters list
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {emp_token}')
        emp_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(emp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(emp_res.data['remaining_voters'], [])

    def test_poll_audience_privacy_whatsapp_settings(self):
        # Create a 3rd active employee so Restricted Employees & Only Share With have rich coverage
        emp_tech_2 = Employee.objects.create(
            employee_id='TEC002',
            full_name='Charlie Tech',
            mobile_number='+919988776677',
            email='charlie@test.com',
            department=self.dept_tech,
            is_active=True
        )

        admin_login = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        admin_token = admin_login.data['access']

        def get_emp_token(emp):
            req = self.client.post(reverse('employee-request-otp'), {
                'full_name': emp.full_name,
                'mobile_number': emp.mobile_number
            })
            ver = self.client.post(reverse('employee-verify-otp'), {
                'mobile_number': emp.mobile_number,
                'otp': req.data['dev_otp']
            })
            return ver.data['access']

        tech_token = get_emp_token(self.emp_tech)
        hr_token = get_emp_token(self.emp_hr)
        tech2_token = get_emp_token(emp_tech_2)

        now = timezone.now()
        base_payload = {
            'description': 'Privacy targeted poll',
            'voting_type': 'single_choice',
            'results_visibility': 'always',
            'start_datetime': (now - timedelta(minutes=5)).isoformat(),
            'end_datetime': (now + timedelta(days=2)).isoformat(),
            'options': [{'text': 'Yes'}, {'text': 'No'}],
        }

        # Scenario 1: Validation errors on empty or all-restricted employee selections
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        bad_share = self.client.post(reverse('poll-list'), {
            **base_payload,
            'title': 'Empty Share',
            'target_audience': 'selected_employees',
            'targeted_employees': [],
        }, format='json')
        self.assertEqual(bad_share.status_code, status.HTTP_400_BAD_REQUEST)

        bad_restrict_empty = self.client.post(reverse('poll-list'), {
            **base_payload,
            'title': 'Empty Restrict',
            'target_audience': 'excluded_employees',
            'targeted_employees': [],
        }, format='json')
        self.assertEqual(bad_restrict_empty.status_code, status.HTTP_400_BAD_REQUEST)

        bad_restrict_all = self.client.post(reverse('poll-list'), {
            **base_payload,
            'title': 'Restrict Everyone',
            'target_audience': 'excluded_employees',
            'targeted_employees': [self.emp_tech.id, self.emp_hr.id, emp_tech_2.id],
        }, format='json')
        self.assertEqual(bad_restrict_all.status_code, status.HTTP_400_BAD_REQUEST)

        # Scenario 2: "Only Share With" (selected_employees) sends notifications & access ONLY to selected employees
        share_res = self.client.post(reverse('poll-list'), {
            **base_payload,
            'title': 'Only Share With Tech1',
            'target_audience': 'selected_employees',
            'targeted_employees': [self.emp_tech.id],
        }, format='json')
        self.assertEqual(share_res.status_code, status.HTTP_201_CREATED)
        share_poll_id = share_res.data['id']
        self.assertEqual(share_res.data['target_employee_ids'], [self.emp_tech.id])

        pub_share = self.client.post(reverse('poll-publish', kwargs={'pk': share_poll_id}), {}, format='json')
        self.assertEqual(pub_share.status_code, status.HTTP_200_OK)

        # Notification created ONLY for self.emp_tech
        share_notifs = set(Notification.objects.filter(link=f'/employee/polls/{share_poll_id}').values_list('recipient_employee_id', flat=True))
        self.assertEqual(share_notifs, {self.emp_tech.id})

        # Unselected employee cannot see, vote, or comment on share_poll
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {hr_token}')
        hr_polls = self.client.get(reverse('poll-list')).data
        hr_ids = {p['id'] for p in (hr_polls if isinstance(hr_polls, list) else hr_polls.get('results', []))}
        self.assertNotIn(share_poll_id, hr_ids)
        self.assertEqual(self.client.get(reverse('poll-detail', kwargs={'pk': share_poll_id})).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            self.client.post(reverse('comment-list'), {'poll': share_poll_id, 'comment': 'Sneak comment'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN
        )

        # Selected employee CAN view and vote; total_eligible == 1
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {tech_token}')
        tech_polls = self.client.get(reverse('poll-list')).data
        tech_ids = {p['id'] for p in (tech_polls if isinstance(tech_polls, list) else tech_polls.get('results', []))}
        self.assertIn(share_poll_id, tech_ids)
        opt_yes = Poll.objects.get(id=share_poll_id).options.first()
        self.assertEqual(self.client.post(reverse('poll-vote', kwargs={'pk': share_poll_id}), {'option_ids': [opt_yes.id]}, format='json').status_code, status.HTTP_201_CREATED)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        share_results = self.client.get(reverse('poll-results', kwargs={'pk': share_poll_id})).data
        self.assertEqual(share_results['total_eligible'], 1)
        self.assertEqual(share_results['remaining_voters'], [])

        # Scenario 3: "Restricted Employees" (excluded_employees) sends notifications & access to all EXCEPT restricted
        restrict_res = self.client.post(reverse('poll-list'), {
            **base_payload,
            'title': 'Except HR User',
            'target_audience': 'excluded_employees',
            'targeted_employees': [self.emp_hr.id],
        }, format='json')
        self.assertEqual(restrict_res.status_code, status.HTTP_201_CREATED)
        restrict_poll_id = restrict_res.data['id']
        self.client.post(reverse('poll-publish', kwargs={'pk': restrict_poll_id}), {}, format='json')

        # Only emp_tech and emp_tech_2 receive notifications
        restrict_notifs = set(Notification.objects.filter(link=f'/employee/polls/{restrict_poll_id}').values_list('recipient_employee_id', flat=True))
        self.assertEqual(restrict_notifs, {self.emp_tech.id, emp_tech_2.id})

        # Restricted emp_hr does NOT see the poll and cannot comment
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {hr_token}')
        hr_polls_2 = self.client.get(reverse('poll-list')).data
        hr_ids_2 = {p['id'] for p in (hr_polls_2 if isinstance(hr_polls_2, list) else hr_polls_2.get('results', []))}
        self.assertNotIn(restrict_poll_id, hr_ids_2)
        self.assertEqual(
            self.client.post(reverse('comment-list'), {'poll': restrict_poll_id, 'comment': 'Blocked'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN
        )

        # Allowed emp_tech CAN see and vote; emp_tech_2 remains in remaining_voters
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {tech_token}')
        r_opt_yes = Poll.objects.get(id=restrict_poll_id).options.first()
        self.assertEqual(self.client.post(reverse('poll-vote', kwargs={'pk': restrict_poll_id}), {'option_ids': [r_opt_yes.id]}, format='json').status_code, status.HTTP_201_CREATED)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        restrict_results = self.client.get(reverse('poll-results', kwargs={'pk': restrict_poll_id})).data
        self.assertEqual(restrict_results['total_eligible'], 2)
        self.assertEqual({r['employee_id'] for r in restrict_results['remaining_voters']}, {'TEC002'})

        # Scenario 4: Live edit of active poll privacy swaps restricted users and syncs notifications
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        r_poll = Poll.objects.get(id=restrict_poll_id)
        edit_res = self.client.put(reverse('poll-detail', kwargs={'pk': restrict_poll_id}), {
            'title': r_poll.title,
            'description': r_poll.description,
            'voting_type': 'single_choice',
            'results_visibility': 'always',
            'start_datetime': self.client.get(reverse('poll-detail', kwargs={'pk': restrict_poll_id})).data['start_datetime'],
            'end_datetime': (now + timedelta(days=2)).isoformat(),
            'target_audience': 'excluded_employees',
            'targeted_employees': [emp_tech_2.id],
            'options': [{'text': 'Yes'}, {'text': 'No'}],
        }, format='json')
        self.assertEqual(edit_res.status_code, status.HTTP_200_OK)

        # emp_hr now has notification and access; emp_tech_2 lost notification and access
        synced_notifs = set(Notification.objects.filter(link=f'/employee/polls/{restrict_poll_id}').values_list('recipient_employee_id', flat=True))
        self.assertEqual(synced_notifs, {self.emp_tech.id, self.emp_hr.id})

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {tech2_token}')
        tech2_polls = self.client.get(reverse('poll-list')).data
        tech2_ids = {p['id'] for p in (tech2_polls if isinstance(tech2_polls, list) else tech2_polls.get('results', []))}
        self.assertNotIn(restrict_poll_id, tech2_ids)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {hr_token}')
        hr_polls_3 = self.client.get(reverse('poll-list')).data
        hr_ids_3 = {p['id'] for p in (hr_polls_3 if isinstance(hr_polls_3, list) else hr_polls_3.get('results', []))}
        self.assertIn(restrict_poll_id, hr_ids_3)

    def test_admin_close_active_poll_early(self):
        admin_login = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        admin_token = admin_login.data['access']

        req = self.client.post(reverse('employee-request-otp'), {
            'full_name': self.emp_tech.full_name,
            'mobile_number': self.emp_tech.mobile_number
        })
        ver = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': self.emp_tech.mobile_number,
            'otp': req.data['dev_otp']
        })
        emp_token = ver.data['access']

        now = timezone.now()
        poll = Poll.objects.create(
            title='Early Close Movie Poll',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            results_visibility='after_closing',
            status='active'
        )
        o1 = PollOption.objects.create(poll=poll, text='Option 1', order=1)
        PollOption.objects.create(poll=poll, text='Option 2', order=2)

        # Employee cannot view results before closing when results_visibility='after_closing'
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {emp_token}')
        pre_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(pre_res.status_code, status.HTTP_403_FORBIDDEN)

        # Employee cannot call close endpoint
        forbidden_close = self.client.post(reverse('poll-close', kwargs={'pk': poll.id}), {}, format='json')
        self.assertEqual(forbidden_close.status_code, status.HTTP_403_FORBIDDEN)

        # Admin closes poll early prior to scheduled end_datetime
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')
        close_res = self.client.post(reverse('poll-close', kwargs={'pk': poll.id}), {}, format='json')
        self.assertEqual(close_res.status_code, status.HTTP_200_OK)
        self.assertEqual(close_res.data['status'], 'closed')
        poll.refresh_from_db()
        self.assertEqual(poll.status, 'closed')
        self.assertLessEqual(poll.end_datetime, timezone.now())

        # Double-close returns 400
        dup_close = self.client.post(reverse('poll-close', kwargs={'pk': poll.id}), {}, format='json')
        self.assertEqual(dup_close.status_code, status.HTTP_400_BAD_REQUEST)

        # Draft poll cannot be closed
        draft_poll = Poll.objects.create(
            title='Draft Poll',
            category=self.category,
            start_datetime=now + timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            status='draft'
        )
        draft_close = self.client.post(reverse('poll-close', kwargs={'pk': draft_poll.id}), {}, format='json')
        self.assertEqual(draft_close.status_code, status.HTTP_400_BAD_REQUEST)

        # Employee can no longer vote, and 'after_closing' results become visible immediately
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {emp_token}')
        blocked_vote = self.client.post(reverse('poll-vote', kwargs={'pk': poll.id}), {'option_ids': [o1.id]}, format='json')
        self.assertEqual(blocked_vote.status_code, status.HTTP_400_BAD_REQUEST)
        post_res = self.client.get(reverse('poll-results', kwargs={'pk': poll.id}))
        self.assertEqual(post_res.status_code, status.HTTP_200_OK)

    def test_poll_description_preserves_exact_whitespace_and_newlines(self):
        admin_login = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        admin_token = admin_login.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')

        now = timezone.now()
        multiline_desc = (
            "Hi Team, \n\n"
            "  The list of upcoming movies has been added below.\n\n"
            "Thank you!\n"
        )
        create_res = self.client.post(reverse('poll-list'), {
            'title': 'Formatted Context Poll',
            'description': multiline_desc,
            'voting_type': 'single_choice',
            'target_audience': 'all',
            'start_datetime': now.isoformat(),
            'end_datetime': (now + timedelta(days=2)).isoformat(),
            'options': [{'text': 'Movie A'}, {'text': 'Movie B'}],
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data['description'], multiline_desc)

        poll_id = create_res.data['id']
        updated_desc = "  Intro line\n\n\nSecond paragraph  "
        update_res = self.client.put(reverse('poll-detail', kwargs={'pk': poll_id}), {
            'title': 'Formatted Context Poll',
            'description': updated_desc,
            'voting_type': 'single_choice',
            'start_datetime': create_res.data['start_datetime'],
            'end_datetime': (now + timedelta(days=3)).isoformat(),
            'options': [{'text': 'Movie A'}, {'text': 'Movie B'}],
        }, format='json')
        self.assertEqual(update_res.status_code, status.HTTP_200_OK)
        self.assertEqual(update_res.data['description'], updated_desc)

    def test_admin_portal_login_with_9597255760(self):
        url = reverse('employee-request-otp')

        # Auto-provision and authenticate Admin with 9597255760
        res = self.client.post(url, {
            'full_name': 'Admin',
            'mobile_number': '+919597255760',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['role'], 'admin')
        self.assertIn('access', res.data)

        created_admin = AdminUser.objects.filter(
            first_name__iexact='Admin',
            phone_number='+919597255760',
        ).first()
        self.assertIsNotNone(created_admin)

        # Subsequent login reuses the same AdminUser record
        res_again = self.client.post(url, {
            'full_name': 'admin',
            'mobile_number': '9597255760',
        }, format='json')
        self.assertEqual(res_again.status_code, status.HTTP_200_OK)
        self.assertEqual(res_again.data['role'], 'admin')
        self.assertEqual(res_again.data['user']['id'], created_admin.id)

        # Unauthorized number with name Admin is rejected
        bad_res = self.client.post(url, {
            'full_name': 'Admin',
            'mobile_number': '+919999999999',
        }, format='json')
        self.assertEqual(bad_res.status_code, status.HTTP_404_NOT_FOUND)

    def test_resolve_movie_poster_images_endpoint(self):
        from unittest.mock import patch
        from core.image_resolver import _POSITIVE_CACHE

        _POSITIVE_CACHE.clear()
        url = reverse('poll-resolve-images')

        # Unauthenticated rejected
        unauth_res = self.client.post(url, {'theme': 'movie', 'options': ['jailer']}, format='json')
        self.assertEqual(unauth_res.status_code, status.HTTP_401_UNAUTHORIZED)

        admin_login = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login.data['access']}")

        mock_imdb = {
            'd': [
                {
                    'id': 'tt11663228',
                    'l': 'Jailer',
                    'qid': 'movie',
                    'q': 'feature',
                    'y': 2023,
                    'i': {'imageUrl': 'https://m.media-amazon.com/images/M/MV5BTestPoster._V1_.jpg'},
                }
            ]
        }
        with patch('core.image_resolver._http_get_json', return_value=mock_imdb):
            res = self.client.post(url, {'theme': 'movie', 'options': ['jailer']}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            res.data['images'].get('jailer'),
            'https://m.media-amazon.com/images/M/MV5BTestPoster._V1_SX600_.jpg',
        )

        # Year-filtered movie poster lookup (e.g. Para sakthi - 1952 vs 2026)
        mock_parasakthi = {
            'd': [
                {
                    'id': 'tt33000001',
                    'l': 'Parasakthi',
                    'qid': 'movie',
                    'q': 'feature',
                    'y': 2026,
                    'i': {'imageUrl': 'https://m.media-amazon.com/images/M/Parasakthi2026._V1_.jpg'},
                },
                {
                    'id': 'tt0187373',
                    'l': 'Parasakthi',
                    'qid': 'movie',
                    'q': 'feature',
                    'y': 1952,
                    'i': {'imageUrl': 'https://m.media-amazon.com/images/M/Parasakthi1952._V1_.jpg'},
                },
            ]
        }
        with patch('core.image_resolver._http_get_json', return_value=mock_parasakthi):
            year_res = self.client.post(
                url,
                {'theme': 'movie', 'options': ['Para sakthi - 1952']},
                format='json',
            )
        self.assertEqual(year_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            year_res.data['images'].get('Para sakthi - 1952'),
            'https://m.media-amazon.com/images/M/Parasakthi1952._V1_SX600_.jpg',
        )

    def test_resolve_theatre_online_images_endpoint(self):
        from unittest.mock import patch
        from core.image_resolver import _POSITIVE_CACHE, _CONTEXT_POOL_CACHE

        _POSITIVE_CACHE.clear()
        _CONTEXT_POOL_CACHE.clear()

        admin_login = self.client.post(reverse('admin-login'), {'username': 'admin_test', 'password': 'AdminTest@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login.data['access']}")

        def fake_http(req_url, timeout=3.0, headers=None):
            if 'commons.wikimedia.org' in req_url and 'multiplex' in req_url:
                return {
                    'query': {
                        'pages': {
                            '1': {
                                'index': 0,
                                'title': 'File:Multiplex_Cinema_Hall.jpg',
                                'imageinfo': [{'mime': 'image/jpeg', 'thumburl': 'https://upload.wikimedia.org/commons/cinema1.jpg'}],
                            },
                            '2': {
                                'index': 1,
                                'title': 'File:Cinema_Auditorium_Seats.jpg',
                                'imageinfo': [{'mime': 'image/jpeg', 'thumburl': 'https://upload.wikimedia.org/commons/cinema2.jpg'}],
                            },
                        }
                    }
                }
            if 'api.openverse.org' in req_url and 'arabian' in req_url:
                return {
                    'results': [
                        {'id': '1', 'title': 'Arabian grilled restaurant dish', 'thumbnail': 'https://openverse.org/arabian_food.jpg'},
                    ]
                }
            return {'query': {'pages': {}}}

        with patch('core.image_resolver._http_get_json', side_effect=fake_http):
            res = self.client.post(
                reverse('poll-resolve-images'),
                {
                    'theme': 'theatre',
                    'title': 'Team Outing - Select a Theatre',
                    'description': 'Choose a cinema',
                    'options': ['Sakthi Cinemas', 'Maharaja Multiplex'],
                },
                format='json',
            )
            food_res = self.client.post(
                reverse('poll-resolve-images'),
                {
                    'theme': 'food',
                    'title': 'Team Outing - Lunch',
                    'description': 'Choose hotel',
                    'options': ['STREET ARABIYA ERODE - Palayapalyam'],
                },
                format='json',
            )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        imgs = res.data['images']
        self.assertIn('Sakthi Cinemas', imgs)
        self.assertIn('Maharaja Multiplex', imgs)
        self.assertNotEqual(imgs['Sakthi Cinemas'], imgs['Maharaja Multiplex'])

        self.assertEqual(food_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            food_res.data['images'].get('STREET ARABIYA ERODE - Palayapalyam'),
            'https://openverse.org/arabian_food.jpg',
        )

    def test_poll_selection_mode_category_create_update_and_results(self):
        admin_token = self.client.post(
            reverse('admin-login'),
            {'username': 'admin_test', 'password': 'AdminTest@123'}
        ).data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {admin_token}')

        now = timezone.now()
        create_res = self.client.post(
            reverse('poll-list'),
            {
                'title': 'Team Plan',
                'description': 'Pick an option',
                'category': None,
                'new_category_name': 'Theater Selection',
                'voting_type': 'single_choice',
                'target_audience': 'all',
                'results_visibility': 'always',
                'start_datetime': now.isoformat(),
                'end_datetime': (now + timedelta(days=2)).isoformat(),
                'status': 'active',
                'options': [{'text': 'Anna Theater'}, {'text': 'Sri Sakthi Cinemas'}],
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data['category_name'], 'Theater Selection')
        poll_id = create_res.data['id']

        update_res = self.client.patch(
            reverse('poll-detail', kwargs={'pk': poll_id}),
            {'new_category_name': 'Hotel Selection'},
            format='json',
        )
        self.assertEqual(update_res.status_code, status.HTTP_200_OK)
        self.assertEqual(update_res.data['category_name'], 'Hotel Selection')

        results_res = self.client.get(reverse('poll-results', kwargs={'pk': poll_id}))
        self.assertEqual(results_res.status_code, status.HTTP_200_OK)
        self.assertEqual(results_res.data['category_name'], 'Hotel Selection')
        self.assertEqual(results_res.data['description'], 'Pick an option')

    def test_resolve_movie_trailer_endpoint(self):
        from unittest.mock import patch
        from core.auth import create_jwt_for_employee
        from core.trailer_resolver import _TRAILER_CACHE

        _TRAILER_CACHE.clear()
        url = reverse('poll-resolve-trailer')

        # Unauthenticated rejected
        unauth_res = self.client.post(url, {'movie': 'Hello Kadhal'}, format='json')
        self.assertEqual(unauth_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Employee authenticated allowed
        emp_tokens = create_jwt_for_employee(self.emp_tech)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {emp_tokens['access']}")

        # Empty movie rejected
        bad_res = self.client.post(url, {'movie': '   '}, format='json')
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        mock_candidates = [
            {
                'video_id': 'rev12345678',
                'title': 'Hello Kadhal Movie Review by Critics',
                'channel': 'Review Channel',
                'duration': '4:10',
                'is_verified': False,
            },
            {
                'video_id': 'blk12345678',
                'title': 'Hello Kadhal - Official Trailer (Blocked Embed)',
                'channel': 'Think Music India',
                'duration': '2:16',
                'is_verified': True,
            },
            {
                'video_id': 'w_xelqOAdRk',
                'title': 'Hello Kadhal Trailer | Arya | Nikhila Vimal',
                'channel': 'Think Music India',
                'duration': '2:16',
                'is_verified': True,
            },
        ]

        def fake_embeddable(vid):
            return vid != 'blk12345678'

        with patch('core.trailer_resolver._fetch_youtube_html_candidates', return_value=mock_candidates), \
             patch('core.trailer_resolver._is_youtube_embeddable', side_effect=fake_embeddable):
            res = self.client.post(url, {'movie': 'Hello Kadhal'}, format='json')

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['video_id'], 'w_xelqOAdRk')
        self.assertEqual(
            res.data['embed_url'],
            'https://www.youtube.com/embed/w_xelqOAdRk?autoplay=1&rel=0&modestbranding=1',
        )
        self.assertEqual(res.data['watch_url'], 'https://www.youtube.com/watch?v=w_xelqOAdRk')

        # Year-filtered trailer selection (1952 vs 2026)
        year_candidates = [
            {
                'video_id': 'new2026vid1',
                'title': 'Parasakthi 2026 Official Trailer',
                'channel': 'Sun TV',
                'duration': '2:20',
                'is_verified': True,
            },
            {
                'video_id': 'old1952vid1',
                'title': 'Parasakthi 1952 Official Trailer | Sivaji Ganesan',
                'channel': 'Rajshri Tamil',
                'duration': '2:05',
                'is_verified': True,
            },
        ]
        with patch('core.trailer_resolver._fetch_youtube_html_candidates', return_value=year_candidates), \
             patch('core.trailer_resolver._is_youtube_embeddable', return_value=True):
            year_res = self.client.post(url, {'movie': 'Para sakthi - 1952'}, format='json')

        self.assertEqual(year_res.status_code, status.HTTP_200_OK)
        self.assertEqual(year_res.data['video_id'], 'old1952vid1')

        # Tamil first-choice priority over another language, plus fallback when Tamil unavailable
        def fake_lang_search(query):
            if 'tamil' in query.lower() and 'pushpa 2' in query.lower():
                return [
                    {
                        'video_id': 'pushtel0001',
                        'title': 'Pushpa 2 The Rule Official Telugu Trailer',
                        'channel': 'Mythri Movie Makers',
                        'duration': '2:45',
                        'is_verified': True,
                    },
                    {
                        'video_id': 'pushtam0001',
                        'title': 'Pushpa 2 The Rule Official Tamil Trailer | Allu Arjun',
                        'channel': 'Mythri Movie Makers',
                        'duration': '2:45',
                        'is_verified': True,
                    },
                ]
            if 'tamil' in query.lower() and 'interstellar' in query.lower():
                return []
            if 'interstellar' in query.lower():
                return [
                    {
                        'video_id': 'intereng001',
                        'title': 'Interstellar - Official Trailer | Warner Bros.',
                        'channel': 'Warner Bros. Pictures',
                        'duration': '2:32',
                        'is_verified': True,
                    },
                ]
            return []

        with patch('core.trailer_resolver._fetch_youtube_html_candidates', side_effect=fake_lang_search), \
             patch('core.trailer_resolver._is_youtube_embeddable', return_value=True):
            tamil_res = self.client.post(url, {'movie': 'Pushpa 2'}, format='json')
            fallback_res = self.client.post(url, {'movie': 'Interstellar'}, format='json')

        self.assertEqual(tamil_res.status_code, status.HTTP_200_OK)
        self.assertEqual(tamil_res.data['video_id'], 'pushtam0001')

        self.assertEqual(fallback_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fallback_res.data['video_id'], 'intereng001')

        # Unverified unknown creator upload must be rejected
        def fake_unverified_only(_query):
            return [
                {
                    'video_id': 'unk12345678',
                    'title': 'Secret Movie Official Tamil Trailer',
                    'channel': 'Random Creator Channel',
                    'duration': '2:10',
                    'is_verified': False,
                }
            ]

        with patch('core.trailer_resolver._fetch_youtube_html_candidates', side_effect=fake_unverified_only), \
             patch('core.trailer_resolver._is_youtube_embeddable', return_value=True):
            unverified_res = self.client.post(url, {'movie': 'Secret Movie'}, format='json')

        self.assertEqual(unverified_res.status_code, status.HTTP_200_OK)
        self.assertIsNone(unverified_res.data['video_id'])
        self.assertFalse(unverified_res.data['is_verified'])

        # Prefix/acronym Tamil trailer (e.g. "AOT - Aakasamlo Oka Tara" -> "AOT Tamil Trailer")
        aot_candidates = [
            {
                'video_id': 'aottamil001',
                'title': 'AOT Tamil Trailer | Dulquer Salmaan',
                'channel': 'T-Series Tamil',
                'duration': '2:28',
                'is_verified': True,
            },
            {
                'video_id': 'aottelugu01',
                'title': 'Aakasamlo Oka Tara Trailer | Dulquer Salmaan',
                'channel': 'Geetha Arts and 2 more',
                'duration': '2:28',
                'is_verified': False,
            },
        ]
        with patch('core.trailer_resolver._fetch_youtube_html_candidates', return_value=aot_candidates), \
             patch('core.trailer_resolver._is_youtube_embeddable', return_value=True):
            aot_res = self.client.post(url, {'movie': 'AOT - Aakasamlo Oka Tara'}, format='json')

        self.assertEqual(aot_res.status_code, status.HTTP_200_OK)
        self.assertEqual(aot_res.data['video_id'], 'aottamil001')
        self.assertTrue(aot_res.data['is_verified'])

        # Spoofed unverified single-owner channel must be rejected, while
        # dotted-initial official collaborator upload ("O.M - Trailer" on Divo Music) succeeds
        om_candidates = [
            {
                'video_id': 'spoof123456',
                'title': 'OM Action Trailer | Hindi Dubbed',
                'channel': 'KVN Entertainment • 1.3M Views • 2 Days ago ...',
                'duration': '1:38',
                'is_verified': False,
            },
            {
                'video_id': 'aGSOpb_6kv8',
                'title': 'O.M - Trailer | Dhanush | Mammootty | Sai Pallavi',
                'channel': 'Divo Music and 2 more',
                'duration': '3:04',
                'is_verified': False,
            },
        ]
        with patch('core.trailer_resolver._fetch_youtube_html_candidates', return_value=om_candidates), \
             patch('core.trailer_resolver._is_youtube_embeddable', return_value=True):
            om_res = self.client.post(url, {'movie': 'O.M - Operation Mole'}, format='json')

        self.assertEqual(om_res.status_code, status.HTTP_200_OK)
        self.assertEqual(om_res.data['video_id'], 'aGSOpb_6kv8')
        self.assertTrue(om_res.data['is_verified'])

        # Unverified single-owner channel even with "Entertainment" in name must be rejected
        spoof_only = [
            {
                'video_id': 'spoof999999',
                'title': 'Unknown Movie Official Tamil Trailer',
                'channel': 'Fake Studio Entertainment',
                'duration': '2:00',
                'is_verified': False,
            }
        ]
        with patch('core.trailer_resolver._fetch_youtube_html_candidates', return_value=spoof_only), \
             patch('core.trailer_resolver._is_youtube_embeddable', return_value=True):
            spoof_res = self.client.post(url, {'movie': 'Unknown Movie'}, format='json')

        self.assertEqual(spoof_res.status_code, status.HTTP_200_OK)
        self.assertIsNone(spoof_res.data['video_id'])

    def test_24_hour_session_lifetime_and_token_refresh(self):
        from django.conf import settings
        from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

        self.assertEqual(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'], timedelta(hours=24))
        self.assertEqual(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'], timedelta(hours=24))

        # Admin login token has 24-hour (86400s) expiration and refreshes cleanly
        admin_res = self.client.post(reverse('admin-login'), {
            'username': 'admin_test',
            'password': 'AdminTest@123'
        })
        self.assertEqual(admin_res.status_code, status.HTTP_200_OK)
        admin_access = AccessToken(admin_res.data['access'])
        self.assertAlmostEqual(admin_access['exp'] - admin_access['iat'], 24 * 3600, delta=5)

        refresh_url = reverse('token-refresh')
        admin_refresh_res = self.client.post(refresh_url, {'refresh': admin_res.data['refresh']}, format='json')
        self.assertEqual(admin_refresh_res.status_code, status.HTTP_200_OK)
        self.assertIn('access', admin_refresh_res.data)

        # Employee token also has 24-hour expiration and refreshes without AdminUser collision
        emp_res = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'Alice Smith',
            'mobile_number': '+919988776655',
        }, format='json')
        self.assertEqual(emp_res.status_code, status.HTTP_200_OK)
        emp_access = AccessToken(emp_res.data['access'])
        self.assertAlmostEqual(emp_access['exp'] - emp_access['iat'], 24 * 3600, delta=5)
        emp_refresh = RefreshToken(emp_res.data['refresh'])
        self.assertAlmostEqual(emp_refresh['exp'] - emp_refresh['iat'], 24 * 3600, delta=5)

        emp_refresh_res = self.client.post(refresh_url, {'refresh': emp_res.data['refresh']}, format='json')
        self.assertEqual(emp_refresh_res.status_code, status.HTTP_200_OK)
        self.assertIn('access', emp_refresh_res.data)

        # Inactive employee cannot refresh token
        self.emp_tech.is_active = False
        self.emp_tech.save(update_fields=['is_active'])
        inactive_refresh = self.client.post(refresh_url, {'refresh': emp_res.data['refresh']}, format='json')
        self.assertEqual(inactive_refresh.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_admin_can_add_manage_and_login_another_admin(self):
        # Employee role cannot access /admins/
        emp_res = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'Alice Smith',
            'mobile_number': '+919988776655',
        }, format='json')
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {emp_res.data['access']}")
        forbidden_res = self.client.get(reverse('admin-user-list'))
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        # Login as existing admin
        login_res = self.client.post(reverse('admin-login'), {
            'username': 'admin_test',
            'password': 'AdminTest@123'
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")

        # Create another admin with same form fields as /login/admin_user_signup
        create_res = self.client.post(reverse('admin-user-list'), {
            'name_or_id': 'Selvakumar',
            'mobile_number': '9876543210',
            'designation': 'HR Director',
            'email': 'selvakumar@gmail.com',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        new_admin_id = create_res.data['id']
        self.assertEqual(create_res.data['name_or_id'], 'Selvakumar')
        self.assertEqual(create_res.data['mobile_number'], '9876543210')
        self.assertEqual(create_res.data['designation'], 'HR Director')
        self.assertEqual(create_res.data['email'], 'selvakumar@gmail.com')
        self.assertTrue(create_res.data['is_active'])

        # Duplicate mobile or email should be rejected
        dup_mobile = self.client.post(reverse('admin-user-list'), {
            'name_or_id': 'Another Admin',
            'mobile_number': '+919876543210',
            'designation': 'Operations Lead',
        }, format='json')
        self.assertEqual(dup_mobile.status_code, status.HTTP_400_BAD_REQUEST)

        dup_email = self.client.post(reverse('admin-user-list'), {
            'name_or_id': 'Another Admin',
            'mobile_number': '9876543211',
            'designation': 'Operations Lead',
            'email': 'selvakumar@gmail.com',
        }, format='json')
        self.assertEqual(dup_email.status_code, status.HTTP_400_BAD_REQUEST)

        # Create admin without optional email generates fallback email
        no_email_res = self.client.post(reverse('admin-user-list'), {
            'name_or_id': 'SGCS099',
            'mobile_number': '9123456789',
            'designation': 'System Administrator',
        }, format='json')
        self.assertEqual(no_email_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(no_email_res.data['email'].endswith('@companypulse.admin'))

        # Newly created admin can log in via portal identification
        self.client.credentials()
        portal_login = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'Selvakumar',
            'mobile_number': '+919876543210',
        }, format='json')
        self.assertEqual(portal_login.status_code, status.HTTP_200_OK)
        self.assertEqual(portal_login.data['role'], 'admin')
        self.assertEqual(portal_login.data['user']['id'], new_admin_id)

        # Existing admin can edit, toggle status, and delete other admin, but not self
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")
        self_del = self.client.delete(reverse('admin-user-detail', kwargs={'pk': self.admin.id}))
        self.assertEqual(self_del.status_code, status.HTTP_400_BAD_REQUEST)

        self_deactivate = self.client.patch(
            reverse('admin-user-status', kwargs={'pk': self.admin.id}),
            {'is_active': False},
            format='json'
        )
        self.assertEqual(self_deactivate.status_code, status.HTTP_400_BAD_REQUEST)

        toggle_res = self.client.patch(
            reverse('admin-user-status', kwargs={'pk': new_admin_id}),
            {'is_active': False},
            format='json'
        )
        self.assertEqual(toggle_res.status_code, status.HTTP_200_OK)
        self.assertFalse(toggle_res.data['is_active'])

        del_res = self.client.delete(reverse('admin-user-detail', kwargs={'pk': new_admin_id}))
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)


class DailyMovieSyncTests(APITestCase):

    def setUp(self):
        from core.models import NowShowingMovie
        NowShowingMovie.objects.all().delete()
        self.admin = AdminUser.objects.create_superuser(
            username='movie_admin',
            email='movie_admin@test.com',
            password='MovieAdmin@123',
        )
        self.verified_movie = NowShowingMovie.objects.create(
            title='Avengers: Doomsday',
            city='Erode',
            languages='English, Hindi, Tamil, Telugu',
            certification='UA13+',
            rating='8.3/10',
            votes='330K+',
            genres='Action, Sci-Fi',
            runtime='',
            poster_url='https://example.com/avengers.jpg',
            bookmyshow_url='https://www.district.in/movies/avengers-doomsday-movie-tickets-in-erode-MV100001',
            is_active=True,
            display_order=1,
        )
        self.regional_movie = NowShowingMovie.objects.create(
            title='Irandu Vaanam',
            city='Erode',
            languages='Tamil',
            certification='UA13+',
            rating='9.7/10',
            votes='59.9K+',
            genres='Drama',
            runtime='2h 10m',
            poster_url='https://example.com/irandu.jpg',
            bookmyshow_url='https://www.district.in/movies/irandu-vaanam-movie-tickets-in-erode-MV212263',
            is_active=True,
            display_order=2,
        )

    def _mock_tmdb_items(self):
        return [
            {
                'tmdb_id': 1,
                'title': 'Avengers: Doomsday',
                'city': 'Erode',
                'languages': 'English',
                'certification': 'UA13+',
                'rating': '8.4/10',
                'votes': '340.0K+',
                'vote_count': 340000,
                'genres': 'Action, Sci-Fi',
                'runtime': '2h 45m',
                'poster_url': 'https://image.tmdb.org/t/p/w500/new_avengers.jpg',
                'release_date': '2026-12-18',
                'is_upcoming': False,
                'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=english',
            },
            {
                'tmdb_id': 2,
                'title': 'Irandu Vaanam',
                'city': 'Erode',
                'languages': 'Tamil',
                'certification': 'UA13+',
                'rating': '7.1/10',
                'votes': '120',
                'vote_count': 120,
                'genres': 'Drama',
                'runtime': '2h 10m',
                'poster_url': 'https://image.tmdb.org/t/p/w500/irandu.jpg',
                'release_date': '2026-12-20',
                'is_upcoming': False,
                'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=tamil',
            },
            {
                'tmdb_id': 3,
                'title': 'Jumanji: Open World',
                'city': 'Erode',
                'languages': 'English',
                'certification': 'UA13+',
                'rating': '7.9/10',
                'votes': '12.5K+',
                'vote_count': 12500,
                'genres': 'Adventure, Comedy',
                'runtime': '2h 05m',
                'poster_url': 'https://image.tmdb.org/t/p/w500/jumanji.jpg',
                'release_date': '2027-01-05',
                'is_upcoming': True,
                'bookmyshow_url': 'https://in.bookmyshow.com/explore/movies-erode?languages=english',
            },
        ]

    def test_smart_sync_updates_higher_votes_and_protects_curated_movies(self):
        from unittest.mock import patch
        from core.models import AuditLog, NowShowingMovie
        from core.tmdb_client import sync_tmdb_movies_to_db

        with patch('core.tmdb_client.fetch_now_playing_india', return_value=self._mock_tmdb_items()):
            summary = sync_tmdb_movies_to_db(max_add=5, source='scheduled', actor_name='test-cron')

        self.assertEqual(summary['updated'], 1)
        self.assertEqual(summary['created'], 1)
        self.assertEqual(summary['skipped'], 1)

        # Higher TMDB vote count updates existing rating/votes/runtime without touching BMS URL
        self.verified_movie.refresh_from_db()
        self.assertEqual(self.verified_movie.rating, '8.4/10')
        self.assertEqual(self.verified_movie.votes, '340.0K+')
        self.assertEqual(self.verified_movie.runtime, '2h 45m')
        self.assertIn('district.in/movies/', self.verified_movie.bookmyshow_url)

        # Sparse TMDB votes must NOT overwrite rich curated BookMyShow stats
        self.regional_movie.refresh_from_db()
        self.assertEqual(self.regional_movie.rating, '9.7/10')
        self.assertEqual(self.regional_movie.votes, '59.9K+')

        # Newly discovered movie stays inactive (Unverified)
        new_movie = NowShowingMovie.objects.get(title='Jumanji: Open World')
        self.assertFalse(new_movie.is_active)

        # AuditLog entry recorded
        self.assertTrue(AuditLog.objects.filter(action='MOVIE_SYNC', user_type='system').exists())

    def test_daily_sync_endpoint_auth_and_idempotency(self):
        import os
        from unittest.mock import patch
        from core.models import AuditLog

        url = reverse('daily-movie-sync')

        # 1. Unauthenticated request rejected
        res_unauth = self.client.post(url, format='json')
        self.assertEqual(res_unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        with patch.dict(os.environ, {'CRON_SECRET': 'super-secret-cron-token-1234', 'TMDB_API_KEY': 'fake-key'}, clear=False):
            # 2. Wrong CRON_SECRET rejected
            res_bad = self.client.post(url, HTTP_AUTHORIZATION='Bearer wrong-token', format='json')
            self.assertEqual(res_bad.status_code, status.HTTP_401_UNAUTHORIZED)

            # 3. Valid CRON_SECRET succeeds and runs seats.movie sync by default
            mock_seats = [
                {
                    'title': 'Avengers: Doomsday',
                    'city': 'Erode',
                    'poster_url': 'https://example.com/avengers.jpg',
                    'certification': 'UA13+',
                    'genres': 'Action, Adventure',
                    'votes': '1.6M+ Likes',
                    'seats_url': 'https://seats.movie/erode/movies/avengers-doomsday-et00439706',
                },
                {
                    'title': 'Jumanji: Open World',
                    'city': 'Erode',
                    'poster_url': 'https://example.com/jumanji.jpg',
                    'certification': 'UA16+',
                    'genres': 'Action, Comedy',
                    'votes': '118K+ Likes',
                    'seats_url': 'https://seats.movie/erode/movies/jumanji-open-world-et00493813',
                },
            ]
            with patch('core.seats_sync.fetch_seats_erode_movies', return_value=mock_seats) as mock_fetch:
                with patch('core.seats_sync._fetch_movie_languages_from_page', return_value={'jumanjiopenworld': 'Tamil, English'}):
                    res_ok = self.client.post(
                        url,
                        HTTP_AUTHORIZATION='Bearer super-secret-cron-token-1234',
                        format='json',
                    )
                    self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
                    self.assertFalse(res_ok.data['skipped_fresh'])
                    self.assertEqual(res_ok.data['updated'], 1)
                    self.assertEqual(res_ok.data['created'], 1)
                    self.assertEqual(res_ok.data['deactivated'], 1)
                    self.assertEqual(mock_fetch.call_count, 1)

                    # 4. Immediate repeat call skips hitting seats.movie (idempotent)
                    res_repeat = self.client.post(
                        url,
                        HTTP_AUTHORIZATION='Bearer super-secret-cron-token-1234',
                        format='json',
                    )
                    self.assertEqual(res_repeat.status_code, status.HTTP_200_OK)
                    self.assertTrue(res_repeat.data['skipped_fresh'])
                    self.assertEqual(mock_fetch.call_count, 1)

                    # 5. force=True bypasses freshness guard
                    res_force = self.client.post(
                        url,
                        {'force': True},
                        HTTP_AUTHORIZATION='Bearer super-secret-cron-token-1234',
                        format='json',
                    )
                    self.assertEqual(res_force.status_code, status.HTTP_200_OK)
                    self.assertFalse(res_force.data['skipped_fresh'])
                    self.assertEqual(mock_fetch.call_count, 2)

        # 6. Admin JWT also allowed & tmdb-status reports last_synced_at
        login_res = self.client.post(reverse('admin-login'), {'username': 'movie_admin', 'password': 'MovieAdmin@123'})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_res.data['access']}")
        with patch.dict(os.environ, {'TMDB_API_KEY': 'fake-key'}, clear=False):
            status_res = self.client.get(reverse('now-showing-movie-tmdb-status'))
            self.assertEqual(status_res.status_code, status.HTTP_200_OK)
            self.assertTrue(status_res.data['configured'])
            self.assertIsNotNone(status_res.data['last_synced_at'])
            self.assertFalse(status_res.data['is_stale'])

            admin_sync = self.client.post(url, format='json')
            self.assertEqual(admin_sync.status_code, status.HTTP_200_OK)
            self.assertTrue(admin_sync.data['skipped_fresh'])

        self.assertGreaterEqual(AuditLog.objects.filter(action='MOVIE_SYNC').count(), 2)

    def test_sync_movies_management_command(self):
        import io
        from unittest.mock import patch
        from django.core.management import call_command

        mock_seats = [
            {
                'title': 'Avengers: Doomsday',
                'city': 'Erode',
                'poster_url': 'https://example.com/avengers.jpg',
                'certification': 'UA13+',
                'genres': 'Action, Adventure',
                'votes': '1.6M+ Likes',
                'seats_url': 'https://seats.movie/erode/movies/avengers-doomsday-et00439706',
            }
        ]
        out = io.StringIO()
        with patch('core.seats_sync.fetch_seats_erode_movies', return_value=mock_seats):
            call_command('sync_movies', '--dry-run', stdout=out)
        output = out.getvalue()
        self.assertIn('DRY RUN', output)
        self.assertIn('movies=1', output)
        # Dry run must not mutate DB
        self.verified_movie.refresh_from_db()
        self.assertEqual(self.verified_movie.votes, '330K+')

    def test_district_showtimes_sync_ist_fix_and_auto_activation(self):
        from datetime import date
        from unittest.mock import patch
        from core.district_sync import _parse_district_time_ist, sync_district_showtimes_to_db
        from core.models import MovieShowtime, NowShowingMovie

        # 1. Verify UTC->IST correction when raw hour violates session_tags window
        d_ist, t_ist = _parse_district_time_ist(
            '2026-12-31T09:00:00+05:30',
            '12_pm_to_4_pm, couple_seat',
            '2026-12-31',
        )
        self.assertEqual(d_ist, date(2026, 12, 31))
        self.assertEqual(t_ist, '02:30 PM')

        # Already-IST timestamp matching tag window must NOT be double-shifted
        d_ok, t_ok = _parse_district_time_ist(
            '2026-12-31T14:30:00+05:30',
            '12_pm_to_4_pm',
            '2026-12-31',
        )
        self.assertEqual(d_ok, date(2026, 12, 31))
        self.assertEqual(t_ok, '02:30 PM')

        # 2. Create an inactive (Unverified) Jumanji row as TMDB would leave it
        unverified_jumanji = NowShowingMovie.objects.create(
            title='Jumanji: Open World',
            city='Erode',
            languages='English',
            is_active=False,
            poster_url='https://example.com/jumanji.jpg',
        )

        mock_rows = [
            {
                'movie_id': '207368',
                'movie_title': 'Jumanji: Open World',
                'movie_languages': 'Tamil',
                'movie_genres': 'Action, Adventure',
                'censor_rating': 'UA16+',
                'duration_min': 121,
                'cinema_name': 'Jayalakshmi Cinemas - Dolby Atmos 4K 3D, Pallipalayam',
                'cinema_address': 'Pallipalayam, Erode, Tamil Nadu 638006, India',
                'distance_km': 4.2,
                'date': '2026-12-31',
                'show_datetime_ist': '2026-12-31T13:00:00+05:30',
                'session_tags': '4_pm_to_7_pm',
                'screen_format': '3D',
                'seats_available_total': 380,
                'seats_total': 401,
                'occupancy_pct': 5,
            },
            {
                'movie_id': '241504',
                'movie_title': 'Navoria',
                'movie_languages': 'Tamil',
                'movie_genres': 'Fantasy, Comedy',
                'censor_rating': 'UA16+',
                'duration_min': 148,
                'cinema_name': 'Royal Cinemas A/C 4K 3D Dolby 7.1 Pallipalayam, Erode',
                'cinema_address': 'R.S Road, Pallipalayam, Tamil Nadu 638006, India',
                'distance_km': 2.7,
                'date': '2026-12-31',
                'show_datetime_ist': '2026-12-31T05:00:00+05:30',
                'session_tags': '8_am_to_12_pm',
                'screen_format': '2D',
                'seats_available_total': 0,
                'seats_total': 528,
                'occupancy_pct': 100,
            },
            {
                'movie_id': '212263',
                'movie_title': 'Irandu Vaanam',
                'movie_languages': 'Tamil',
                'movie_genres': 'Romance, Fantasy',
                'censor_rating': 'UA13+',
                'duration_min': 159,
                'cinema_name': 'Vikram Cinemas A/C 4K 3D Dolby 7.1',
                'cinema_address': 'Pallipalayam, Erode, India',
                'distance_km': 3.0,
                'date': '2026-12-31',
                'show_datetime_ist': '2026-12-31T17:00:00+05:30',
                'session_tags': '7_pm_to_12_am',
                'screen_format': '2D',
                'seats_available_total': 100,
                'seats_total': 400,
                'occupancy_pct': 75,
            },
        ]

        # Seed a stale past showtime to verify pruning removes it
        MovieShowtime.objects.create(
            movie=self.regional_movie,
            theater_name='Old BMS Theater',
            show_date=date(2026, 12, 29),
            time_label='04:15 PM',
            availability='available',
            bookmyshow_url='https://in.bookmyshow.com/movies/erode/old',
        )

        with patch('core.district_sync.fetch_district_erode_showtimes', return_value=mock_rows):
            with patch('core.image_resolver.resolve_option_images_batch', return_value={'Navoria': 'https://example.com/navoria.jpg'}):
                summary = sync_district_showtimes_to_db(city='Erode', target_date='2026-12-31', source='scheduled')

        self.assertEqual(summary['movies_found'], 3)
        self.assertEqual(summary['created'], 1)
        self.assertEqual(summary['activated'], 1)
        self.assertEqual(summary['showtimes_upserted'], 3)
        self.assertGreaterEqual(summary['purged_showtimes'], 1)

        # Jumanji promoted from Unverified -> active In Erode with exact District URL
        unverified_jumanji.refresh_from_db()
        self.assertTrue(unverified_jumanji.is_active)
        self.assertEqual(unverified_jumanji.runtime, '2h 1m')
        self.assertIn('district.in/movies/jumanji-open-world-movie-tickets-in-erode-MV207368', unverified_jumanji.bookmyshow_url)
        j_show = MovieShowtime.objects.get(movie=unverified_jumanji)
        self.assertEqual(j_show.time_label, '06:30 PM')
        self.assertEqual(j_show.availability, 'available')
        self.assertIn('4.2 km away', j_show.theater_area)

        # Navoria created active with poster, District URL & sold_out status
        navoria = NowShowingMovie.objects.get(title='Navoria')
        self.assertTrue(navoria.is_active)
        self.assertEqual(navoria.poster_url, 'https://example.com/navoria.jpg')
        self.assertIn('MV241504', navoria.bookmyshow_url)
        n_show = MovieShowtime.objects.get(movie=navoria)
        self.assertEqual(n_show.time_label, '10:30 AM')
        self.assertEqual(n_show.availability, 'sold_out')

        # Existing curated Irandu Vaanam keeps rating/votes, switches URL to District, and removes old past showtime
        self.regional_movie.refresh_from_db()
        self.assertEqual(self.regional_movie.votes, '59.9K+')
        self.assertIn('MV212263', self.regional_movie.bookmyshow_url)
        self.assertEqual(MovieShowtime.objects.filter(movie=self.regional_movie).count(), 1)
        i_show = MovieShowtime.objects.get(movie=self.regional_movie)
        self.assertEqual(i_show.time_label, '10:30 PM')
        self.assertEqual(i_show.availability, 'fast_filling')

        # Non-District movie (Avengers: Doomsday) deactivated automatically
        self.verified_movie.refresh_from_db()
        self.assertFalse(self.verified_movie.is_active)







