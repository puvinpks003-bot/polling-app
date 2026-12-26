import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { employeeApi, pollApi } from '../../lib/api';
import { Employee, Poll, TargetAudience } from '../../types';
import { Card, Badge, Button, Modal, Pagination, PollLoadingScreen, cn } from '../../components/ui';
import { PollAudienceSelector } from '../../components/poll/PollAudienceSelector';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import {
  POLL_SELECTION_OPTIONS,
  PollSelectionMode,
  getNextOptionsForSelectionMode,
  resolveInitialSelectionMode,
  selectionModeToCategoryName,
} from '../../lib/movieTheme';
import {
  ArrowLeft, Eye, Edit3, Trash2, Search, AlertCircle, Plus, Trash, Lock,
  RotateCcw, ShieldAlert, Sparkles, X, CheckCircle2, Clock, Play, XCircle
} from 'lucide-react';
import {
  getKolkataDatetimeLocalString,
  toKolkataIsoString,
  formatIndiaDateTime
} from '../../lib/date';
import {
  validatePollForm,
  isPollEndCompleted as checkPollEndCompleted,
  hasPollStarted as checkPollStarted,
  hasInvalidPollWindow
} from '../../lib/pollValidation';

export type PollSection = 'all' | 'active' | 'scheduled' | 'draft' | 'closed';

export interface PollStatusPageProps {
  section?: PollSection;
}

export const PollStatusPage: React.FC<PollStatusPageProps> = ({ section: propSection }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Determine section from prop, pathname, or query param
  const sectionFromPath = (() => {
    if (location.pathname.endsWith('/active')) return 'active';
    if (location.pathname.endsWith('/scheduled')) return 'scheduled';
    if (location.pathname.endsWith('/draft')) return 'draft';
    if (location.pathname.endsWith('/closed')) return 'closed';
    if (location.pathname.endsWith('/all') || location.pathname.endsWith('/overview')) return 'all';
    return null;
  })();

  const currentSection: PollSection =
    propSection || sectionFromPath || (searchParams.get('status') as PollSection) || 'all';

  const isViewAllScreen = currentSection === 'all';

  // Overview page keeps its own filter state so all filter tabs remain visible while filtering
  const [overviewFilter, setOverviewFilter] = useState<PollSection>('all');
  const activeFilter: PollSection = isViewAllScreen ? overviewFilter : currentSection;

  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [toastMsg, setToastMsg] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isViewAllScreen) return;
    const param = searchParams.get('filter') as PollSection | null;
    if (param && ['all', 'active', 'scheduled', 'draft', 'closed'].includes(param)) {
      setOverviewFilter(param);
    } else {
      setOverviewFilter('all');
    }
  }, [isViewAllScreen, location.pathname, searchParams]);

  // Set dedicated document title per section
  useEffect(() => {
    switch (currentSection) {
      case 'active':
        document.title = 'Active Polls | SG ONE Admin';
        break;
      case 'scheduled':
        document.title = 'Scheduled Polls | SG ONE Admin';
        break;
      case 'draft':
        document.title = 'Draft Polls | SG ONE Admin';
        break;
      case 'closed':
        document.title = 'Closed Polls | SG ONE Admin';
        break;
      default:
        document.title = 'All Company Polls Overview | SG ONE Admin';
        break;
    }
  }, [currentSection]);

  // Live ticking 1-second clock for real-time countdown
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const getEndedAtCountdown = (endDatetime: string) => {
    if (!endDatetime) return { text: 'No deadline set', isExpired: false, isNear: false };
    const endMs = new Date(endDatetime).getTime();
    const diffMs = endMs - nowMs;
    if (diffMs <= 0) {
      return { text: 'Concluded', isExpired: true, isNear: false };
    }
    const totalSecs = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSecs / 86400);
    const hours = Math.floor((totalSecs % 86400) / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    const pad = (n: number) => String(n).padStart(2, '0');
    const isNear = totalSecs < 3600; // Less than 1 hour

    return {
      text: `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`,
      isExpired: false,
      isNear,
    };
  };

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingPoll, setEditingPoll] = useState<Poll | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editVotingType, setEditVotingType] = useState<string>('single_choice');
  const [editSelectionMode, setEditSelectionMode] = useState<PollSelectionMode>('movie_selection');
  const [editOptions, setEditOptions] = useState<{ id?: number; text: string }[]>([]);
  const [editStartDatetime, setEditStartDatetime] = useState('');
  const [editEndDatetime, setEditEndDatetime] = useState('');
  const [editResultsVisibility, setEditResultsVisibility] = useState<string>('always');
  const [editTargetAudience, setEditTargetAudience] = useState<TargetAudience>('all');
  const [editTargetedEmployeeIds, setEditTargetedEmployeeIds] = useState<number[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [resetVotesOnSave, setResetVotesOnSave] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const {
    themeMeta: editThemeMeta,
    getOptionImage: getEditOptionImage,
    markImageFailed: markEditImageFailed,
  } = usePollOptionImages(
    isEditModalOpen && editingPoll
      ? {
          title: editTitle,
          description: editDescription,
          category_name: editingPoll.category_name,
          selection_mode: editSelectionMode,
          cover_image: editingPoll.cover_image,
          voting_type: editVotingType,
          options: editOptions,
        }
      : null,
    450
  );

  // Resubmit Modal State (Voter Roster for Selected Poll)
  const [isResubmitModalOpen, setIsResubmitModalOpen] = useState(false);
  const [resubmitPoll, setResubmitPoll] = useState<Poll | null>(null);
  const [resubmitVoters, setResubmitVoters] = useState<any[]>([]);
  const [votersLoading, setVotersLoading] = useState(false);
  const [voterSearch, setVoterSearch] = useState('');
  const [selectedVoterForReset, setSelectedVoterForReset] = useState<any | null>(null);
  const [isConfirmResetOpen, setIsConfirmResetOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Delete Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingPoll, setDeletingPoll] = useState<Poll | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Activate Draft Poll Modal State
  const [isActivateModalOpen, setIsActivateModalOpen] = useState(false);
  const [activatingPoll, setActivatingPoll] = useState<Poll | null>(null);
  const [activateLoading, setActivateLoading] = useState(false);
  const [activateError, setActivateError] = useState<string | null>(null);

  // Close Active Poll Early Modal State
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [closingPoll, setClosingPoll] = useState<Poll | null>(null);
  const [closeLoading, setCloseLoading] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const isPollEndCompleted = (endDatetime?: string) =>
    checkPollEndCompleted(endDatetime, nowMs);

  const hasPollStarted = (startDatetime?: string) =>
    checkPollStarted(startDatetime, nowMs);

  const handleOverviewTabChange = (tab: PollSection) => {
    setOverviewFilter(tab);
    setSearchParams(tab === 'all' ? {} : { filter: tab }, { replace: true });
  };

  const loadPolls = async () => {
    try {
      const data = await pollApi.list();
      setPolls(data);
    } catch (err) {
      console.error('Failed to load polls:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolls();
    setLoadingEmployees(true);
    employeeApi
      .list({ is_active: true })
      .then((list) => setEmployees(list))
      .catch((err) => console.error('Failed to load employees:', err))
      .finally(() => setLoadingEmployees(false));
  }, []);

  // Action: View (voting results only)
  const handleView = (poll: Poll) => {
    navigate(`/admin/results?poll_id=${poll.id}`);
  };

  // Action: Edit
  const handleOpenEdit = (poll: Poll) => {
    setEditingPoll(poll);
    setEditTitle(poll.title);
    setEditDescription(poll.description || '');
    setEditVotingType(poll.voting_type);
    setEditSelectionMode(resolveInitialSelectionMode(poll));
    setEditOptions(
      poll.options && poll.options.length > 0
        ? poll.options.map((o) => ({ id: o.id, text: o.text }))
        : [{ text: '' }, { text: '' }]
    );
    setEditStartDatetime(getKolkataDatetimeLocalString(poll.start_datetime));
    setEditEndDatetime(getKolkataDatetimeLocalString(poll.end_datetime));
    setEditResultsVisibility(poll.results_visibility || 'always');
    setEditTargetAudience(poll.target_audience || 'all');
    setEditTargetedEmployeeIds(poll.target_employee_ids || []);
    setResetVotesOnSave(false);
    setEditError(null);
    setIsEditModalOpen(true);
  };

  const hasPollStructuralChange = (poll: Poll) => {
    if (editVotingType !== poll.voting_type) return true;
    const existingTexts = (poll.options || []).map((o) => o.text.trim());
    const currentTexts =
      editVotingType === 'rating'
        ? ['Rating (1-10)']
        : editOptions.map((o) => o.text.trim()).filter((t) => t.length > 0);
    return (
      existingTexts.length !== currentTexts.length ||
      existingTexts.some((t, idx) => t !== currentTexts[idx])
    );
  };

  const handleEditVotingTypeChange = (nextType: string) => {
    setEditVotingType(nextType);
    if (nextType === 'yes_no') {
      setEditSelectionMode('confirmation_selection');
      setEditOptions([{ text: 'Yes' }, { text: 'No' }]);
    } else if (nextType !== 'rating' && editOptions.filter((o) => o.text.trim().length > 0 && o.text !== 'Rating (1-10)').length < 2) {
      setEditOptions([{ text: 'Option 1' }, { text: 'Option 2' }]);
    }
  };

  const handleEditSelectionModeChange = (nextMode: PollSelectionMode) => {
    setEditSelectionMode(nextMode);
    if (nextMode !== 'confirmation_selection' && editVotingType === 'yes_no') {
      setEditVotingType('single_choice');
    }
    const nextOptions = getNextOptionsForSelectionMode(nextMode, editOptions);
    if (nextOptions) {
      setEditOptions(nextOptions);
    }
  };

  const handleOptionChange = (idx: number, val: string) => {
    setEditOptions((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], text: val };
      return next;
    });
  };

  const handleAddOption = () => {
    setEditOptions((prev) => [...prev, { text: '' }]);
  };

  const handleRemoveOption = (idx: number) => {
    setEditOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPoll) return;

    const isActivePoll = editingPoll.status === 'active';
    const effectiveStartDatetime = isActivePoll ? editingPoll.start_datetime : editStartDatetime;
    const isChoiceType = ['single_choice', 'multiple_choice', 'yes_no', 'ranked_choice'].includes(editVotingType);

    const validationErr = validatePollForm({
      title: editTitle,
      votingType: editVotingType,
      options: editOptions,
      startDatetime: effectiveStartDatetime,
      endDatetime: editEndDatetime,
      requireFutureEnd: isActivePoll,
      validateOptions: isChoiceType,
      targetAudience: editTargetAudience,
      targetedEmployeeIds: editTargetedEmployeeIds,
      activeEmployeeCount: employees.filter((emp) => emp.is_active).length,
    });
    if (validationErr) {
      setEditError(validationErr);
      return;
    }

    const hasVotes = (editingPoll.total_votes || 0) > 0;
    const willResetVotes = hasVotes && (hasPollStructuralChange(editingPoll) || resetVotesOnSave);

    setEditLoading(true);
    setEditError(null);

    try {
      const payload: any = {
        title: editTitle.trim(),
        description: editDescription,
        new_category_name: selectionModeToCategoryName(editSelectionMode),
        voting_type: editVotingType,
        start_datetime: isActivePoll ? editingPoll.start_datetime : toKolkataIsoString(editStartDatetime),
        end_datetime: toKolkataIsoString(editEndDatetime),
        results_visibility: editResultsVisibility,
        target_audience: editTargetAudience,
        targeted_employees:
          editTargetAudience === 'selected_employees' || editTargetAudience === 'excluded_employees'
            ? editTargetedEmployeeIds
            : [],
        reset_votes: willResetVotes,
        options:
          editVotingType === 'rating'
            ? [{ text: 'Rating (1-10)' }]
            : editOptions
                .filter((o) => o.text.trim().length > 0)
                .map((o) => ({
                  ...(o.id ? { id: o.id } : {}),
                  text: o.text.trim(),
                })),
      };

      await pollApi.update(editingPoll.id, payload);
      setToastMsg({
        message: willResetVotes
          ? `Poll "${editTitle}" updated! Existing votes were cleared so employees can resubmit.`
          : `Poll "${editTitle}" updated successfully!`,
        type: 'success',
      });
      setIsEditModalOpen(false);
      setEditingPoll(null);
      loadPolls();
    } catch (err: any) {
      console.error('Failed to update poll:', err);
      const detail = err.response?.data?.detail || err.response?.data?.error || JSON.stringify(err.response?.data) || 'Failed to update poll.';
      setEditError(detail);
    } finally {
      setEditLoading(false);
    }
  };

  // Action: Resubmit (Voter records reset)
  const handleOpenResubmitModal = async (poll: Poll) => {
    setResubmitPoll(poll);
    setVoterSearch('');
    setResetError(null);
    setIsResubmitModalOpen(true);
    setVotersLoading(true);
    try {
      const results = await pollApi.getResults(poll.id);
      setResubmitVoters(results.voters || []);
    } catch (err: any) {
      console.error('Failed to load poll voters:', err);
      setResubmitVoters([]);
    } finally {
      setVotersLoading(false);
    }
  };

  const handlePromptReset = (voter: any) => {
    setSelectedVoterForReset(voter);
    setResetError(null);
    setIsConfirmResetOpen(true);
  };

  const handleExecuteReset = async () => {
    if (!resubmitPoll || !selectedVoterForReset) return;
    setResetLoading(true);
    setResetError(null);
    try {
      const res = await pollApi.resetVote(resubmitPoll.id, selectedVoterForReset.employee_pk);
      setToastMsg({
        message: res.message || `Vote for ${selectedVoterForReset.employee_name} reset successfully!`,
        type: 'success',
      });
      setIsConfirmResetOpen(false);
      setSelectedVoterForReset(null);
      // Reload voters
      const results = await pollApi.getResults(resubmitPoll.id);
      setResubmitVoters(results.voters || []);
      // Reload poll stats
      loadPolls();
    } catch (err: any) {
      setResetError(err.response?.data?.error || 'Failed to reset vote.');
    } finally {
      setResetLoading(false);
    }
  };

  // Action: Delete
  const handleOpenDelete = (poll: Poll) => {
    setDeletingPoll(poll);
    setDeleteError(null);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingPoll) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await pollApi.delete(deletingPoll.id);
      setToastMsg({ message: `Poll "${deletingPoll.title}" deleted successfully!`, type: 'success' });
      setIsDeleteModalOpen(false);
      setDeletingPoll(null);
      loadPolls();
    } catch (err: any) {
      console.error('Failed to delete poll:', err);
      setDeleteError(err.response?.data?.detail || err.response?.data?.error || 'Failed to delete poll.');
    } finally {
      setDeleteLoading(false);
    }
  };

  // Action: Activate Draft Poll
  const handleOpenActivate = (poll: Poll) => {
    if (isPollEndCompleted(poll.end_datetime) || hasInvalidPollWindow(poll.start_datetime, poll.end_datetime)) {
      return;
    }
    setActivatingPoll(poll);
    setActivateError(null);
    setIsActivateModalOpen(true);
  };

  const handleConfirmActivate = async () => {
    if (!activatingPoll) return;
    if (isPollEndCompleted(activatingPoll.end_datetime)) {
      setActivateError('End date and time has already passed. Update the deadline before publishing.');
      return;
    }
    if (hasInvalidPollWindow(activatingPoll.start_datetime, activatingPoll.end_datetime)) {
      setActivateError('Start date and time must be earlier than end date and time.');
      return;
    }
    setActivateLoading(true);
    setActivateError(null);
    try {
      const updated = await pollApi.publish(activatingPoll.id);
      const isScheduled = updated.status === 'scheduled';
      setToastMsg({
        message: isScheduled
          ? `Poll "${activatingPoll.title}" has been scheduled!`
          : `Poll "${activatingPoll.title}" is now an Active Poll!`,
        type: 'success',
      });
      setIsActivateModalOpen(false);
      setActivatingPoll(null);
      loadPolls();
    } catch (err: any) {
      console.error('Failed to publish poll:', err);
      setActivateError(err.response?.data?.detail || err.response?.data?.error || 'Failed to publish poll.');
    } finally {
      setActivateLoading(false);
    }
  };

  // Action: Close Active Poll Early
  const handleOpenCloseModal = (poll: Poll) => {
    setClosingPoll(poll);
    setCloseError(null);
    setIsCloseModalOpen(true);
  };

  const handleConfirmClosePoll = async () => {
    if (!closingPoll) return;
    setCloseLoading(true);
    setCloseError(null);
    try {
      await pollApi.close(closingPoll.id);
      setToastMsg({
        message: `Poll "${closingPoll.title}" has been closed early.`,
        type: 'success',
      });
      setIsCloseModalOpen(false);
      setClosingPoll(null);
      loadPolls();
    } catch (err: any) {
      console.error('Failed to close poll:', err);
      setCloseError(err.response?.data?.detail || err.response?.data?.error || 'Failed to close poll.');
    } finally {
      setCloseLoading(false);
    }
  };

  // Count calculations
  const counts = {
    all: polls.length,
    active: polls.filter((p) => p.status === 'active').length,
    scheduled: polls.filter((p) => p.status === 'scheduled').length,
    draft: polls.filter((p) => p.status === 'draft').length,
    closed: polls.filter((p) => p.status === 'closed').length,
  };

  // Filtered polls
  const filteredPolls = polls.filter((p) => {
    const matchesSection = activeFilter === 'all' ? true : p.status === activeFilter;
    const matchesSearch =
      searchQuery.trim() === '' ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesSection && matchesSearch;
  });

  const overviewTabs: { key: PollSection; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'active', label: 'Active', count: counts.active },
    { key: 'scheduled', label: 'Scheduled', count: counts.scheduled },
    { key: 'draft', label: 'Draft', count: counts.draft },
    { key: 'closed', label: 'Closed', count: counts.closed },
  ];

  const getPageTitle = () => {
    switch (currentSection) {
      case 'active':
        return 'Active Polls';
      case 'scheduled':
        return 'Scheduled Polls';
      case 'draft':
        return 'Draft Polls';
      case 'closed':
        return 'Closed Polls';
      default:
        return 'All Company Polls';
    }
  };

  const getStatusBadgeText = () => {
    switch (currentSection) {
      case 'active':
        return `Active Polls (${counts.active} Total)`;
      case 'scheduled':
        return `Scheduled Polls (${counts.scheduled} Total)`;
      case 'draft':
        return `Draft Polls (${counts.draft} Total)`;
      case 'closed':
        return `Closed Polls (${counts.closed} Total)`;
      default:
        return `All Polls (${counts.all} Total)`;
    }
  };

  const getStatusSubtitle = () => {
    switch (currentSection) {
      case 'active':
        return 'Currently open active company polls accepting employee ballots';
      case 'scheduled':
        return 'Upcoming scheduled company polls awaiting launch window';
      case 'draft':
        return 'Draft company polls currently under configuration';
      case 'closed':
        return 'Concluded voting sessions with finalized ballot records';
      default:
        return 'Company-wide polling overview across all lifecycle states';
    }
  };

  const filteredVoters = resubmitVoters.filter((v: any) => {
    if (!voterSearch.trim()) return true;
    const term = voterSearch.toLowerCase();
    return (
      (v.employee_name && v.employee_name.toLowerCase().includes(term)) ||
      (v.employee_id && v.employee_id.toLowerCase().includes(term))
    );
  });

  // Pagination State (10 records per page)
  const [pollPage, setPollPage] = useState(1);
  const POLL_PAGE_SIZE = 10;
  const [voterPage, setVoterPage] = useState(1);
  const VOTER_PAGE_SIZE = 10;

  useEffect(() => {
    setPollPage(1);
  }, [activeFilter, searchQuery]);

  useEffect(() => {
    setVoterPage(1);
  }, [voterSearch, isResubmitModalOpen]);

  const paginatedPolls = filteredPolls.slice(
    (pollPage - 1) * POLL_PAGE_SIZE,
    pollPage * POLL_PAGE_SIZE
  );

  const paginatedVoters = filteredVoters.slice(
    (voterPage - 1) * VOTER_PAGE_SIZE,
    voterPage * VOTER_PAGE_SIZE
  );

  if (loading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-4">
      {/* Back to Dashboard Navigation */}
      <div className="flex items-center gap-2.5 py-1 flex-wrap">
        <button
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-500/10 border border-white/[0.08] text-xs font-semibold text-zinc-300 hover:text-white hover:border-orange-500/40 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-orange-400" />
          <span>Back to Overview</span>
        </button>
        {!isViewAllScreen && (
          <button
            onClick={() => navigate('/admin/polls/overview')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/12 border border-amber-500/25 text-xs font-semibold text-amber-400 hover:bg-amber-500/20 transition-all cursor-pointer"
          >
            <span>View All Polls</span>
          </button>
        )}
      </div>

      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={cn(
            "p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-in fade-in slide-in-from-top-2",
            toastMsg.type === 'success'
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          )}
        >
          <div className="flex items-center gap-2.5">
            {toastMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{toastMsg.message}</span>
          </div>
          <button
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-white text-xs px-2 py-0.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Table Card */}
      <Card className="p-5 sm:p-6 space-y-5 bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
        {/* Header + Tabs + Search Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Title & Badge & Subtitle */}
          <div>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">{getPageTitle()}</h2>
              <span className="px-3 py-0.5 rounded-full bg-amber-500/14 text-amber-400 border border-amber-500/25 text-xs font-bold">
                {getStatusBadgeText()}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">{getStatusSubtitle()}</p>
          </div>

          {/* Right Controls: Filter Tabs (only on View All Overview) + Search */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto">
            {/* Filter Tabs - ALWAYS visible on the separate View All Overview page */}
            {isViewAllScreen && (
              <div className="flex flex-wrap items-center gap-1 bg-zinc-500/[0.08] p-1 rounded-xl border border-white/[0.08] text-xs">
                {overviewTabs.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => handleOverviewTabChange(tab.key)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer",
                      overviewFilter === tab.key
                        ? "bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white shadow-[0_4px_12px_rgba(234,88,12,0.35)] keep-white"
                        : "text-zinc-400 hover:text-white hover:bg-white/[0.06]"
                    )}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
            )}

            {/* Search Box */}
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder={`Search ${activeFilter !== 'all' ? activeFilter : ''} polls...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="v32-input w-full pl-9 pr-3 py-2 bg-[#121316] border border-white/[0.09] rounded-xl text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Content Table */}
        {filteredPolls.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400 bg-[#060d24]/60 rounded-xl border border-blue-400/15">
            <p className="font-semibold text-slate-200">No {activeFilter !== 'all' ? activeFilter : ''} polls found.</p>
            <p className="text-[11px] text-slate-500 mt-1">There are currently no polls matching this filter.</p>
          </div>
        ) : (
          (() => {
            const isDraftView = activeFilter === 'draft';
            return (
              <>
                {/* Mobile Card Stack (< md) */}
                <div className="md:hidden space-y-2.5">
                  {paginatedPolls.map((poll) => {
                    const status = poll.status;
                    const endCompleted = isPollEndCompleted(poll.end_datetime);
                    const countdown = status === 'active' ? getEndedAtCountdown(poll.end_datetime) : null;
                    const started = hasPollStarted(poll.start_datetime);
                    const invalidWindow = hasInvalidPollWindow(poll.start_datetime, poll.end_datetime);
                    return (
                      <div
                        key={poll.id}
                        className="v32-card rounded-2xl border p-3.5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-bold text-white leading-snug line-clamp-1">
                              {poll.title}
                            </h3>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400 capitalize">
                              <span>{poll.voting_type.replace('_', ' ')}</span>
                              {poll.end_datetime && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono">
                                    {countdown ? countdown.text : formatIndiaDateTime(poll.end_datetime, true)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0',
                              status === 'active' && 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
                              status === 'scheduled' && 'bg-blue-500/10 text-blue-400 border-blue-500/30',
                              status === 'draft' && 'bg-purple-500/10 text-purple-400 border-purple-500/30',
                              status === 'closed' && 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                            )}
                          >
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                status === 'active' && 'bg-emerald-400 animate-pulse',
                                status === 'scheduled' && 'bg-blue-400',
                                status === 'draft' && 'bg-purple-400',
                                status === 'closed' && 'bg-amber-400'
                              )}
                            />
                            <span className="capitalize">{status}</span>
                          </span>
                        </div>

                        {!isDraftView && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>{poll.total_votes || 0} votes</span>
                              <span className="font-mono font-semibold text-amber-400">
                                {poll.participation_rate || 0}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-zinc-500/20 overflow-hidden">
                              <div
                                className="bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c] h-1.5 rounded-full"
                                style={{ width: `${poll.participation_rate || 0}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/[0.06]">
                          {isDraftView && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={endCompleted || invalidWindow}
                              onClick={() => handleOpenActivate(poll)}
                              className="h-8 flex-1 text-xs text-emerald-400 border-emerald-500/30 gap-1"
                            >
                              {started ? <Play className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                              <span>{started ? 'Activate' : 'Schedule'}</span>
                            </Button>
                          )}
                          {status !== 'draft' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleView(poll)}
                              className="h-8 flex-1 text-xs text-amber-400 border-amber-500/30 gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEdit(poll)}
                            className="h-8 flex-1 text-xs text-orange-400 border-orange-500/30 gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </Button>
                          {status === 'active' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenResubmitModal(poll)}
                              className="h-8 flex-1 text-xs text-amber-400 border-amber-500/30 gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reset</span>
                            </Button>
                          )}
                          {status === 'active' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenCloseModal(poll)}
                              className="h-8 text-xs text-orange-400 border-orange-500/30 gap-1"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Close</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (md:+) */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-blue-400/15 bg-[#060d24]/60">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead className="uppercase bg-[#08112b]/95 text-slate-400 border-b border-blue-400/15 text-[11px] font-semibold tracking-wider">
                      <tr>
                        <th className="px-4 py-3.5 min-w-[180px]">POLL TITLE</th>
                        <th className="px-3.5 py-3.5">TYPE</th>
                        <th className="px-3.5 py-3.5">STATUS</th>
                        <th className="px-3.5 py-3.5">DEADLINE</th>
                        {isDraftView ? (
                          <th className="px-3.5 py-3.5">ACTIVE POLL</th>
                        ) : (
                          <>
                            <th className="px-3 py-3.5 text-center">VOTES</th>
                            <th className="px-3.5 py-3.5">PARTICIPATION</th>
                          </>
                        )}
                        <th className="px-4 py-3.5 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-400/10">
                      {paginatedPolls.map((poll) => {
                        const status = poll.status;
                        const endCompleted = isPollEndCompleted(poll.end_datetime);
                        return (
                          <tr key={poll.id} className="hover:bg-blue-500/[0.06] transition-colors group">
                            {/* Poll Title & Context Description */}
                            <td className="px-4 py-3.5 min-w-[180px] max-w-[260px]">
                              <div className="font-bold text-white text-sm leading-snug group-hover:text-blue-300 transition-colors">
                                {poll.title}
                              </div>
                              {poll.description && (
                                <div className="text-xs text-slate-400 mt-0.5 line-clamp-2 whitespace-pre-wrap">
                                  {poll.description}
                                </div>
                              )}
                            </td>

                            {/* Type */}
                            <td className="px-3.5 py-3.5 capitalize text-xs text-slate-300 whitespace-nowrap">
                              {poll.voting_type.replace('_', ' ')}
                            </td>

                            {/* Status */}
                            <td className="px-3.5 py-3.5 whitespace-nowrap">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border",
                                  status === 'active' && "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
                                  status === 'scheduled' && "bg-blue-500/10 text-blue-400 border-blue-500/30",
                                  status === 'draft' && "bg-purple-500/10 text-purple-400 border-purple-500/30",
                                  status === 'closed' && "bg-amber-500/10 text-amber-400 border-amber-500/30"
                                )}
                              >
                                <span
                                  className={cn(
                                    "w-1.5 h-1.5 rounded-full",
                                    status === 'active' && "bg-emerald-400 animate-pulse",
                                    status === 'scheduled' && "bg-blue-400",
                                    status === 'draft' && "bg-purple-400",
                                    status === 'closed' && "bg-amber-400"
                                  )}
                                />
                                <span className="capitalize">{status}</span>
                              </span>
                            </td>

                            {/* ENDED AT Column with live ticking countdown */}
                            <td className="px-3.5 py-3.5 whitespace-nowrap">
                              {status === 'active' ? (
                                (() => {
                                  const countdown = getEndedAtCountdown(poll.end_datetime);
                                  return (
                                    <div>
                                      <div
                                        className={cn(
                                          "font-mono text-xs font-bold flex items-center gap-1.5",
                                          countdown.isExpired
                                            ? "text-rose-400"
                                            : countdown.isNear
                                            ? "text-amber-400 animate-pulse"
                                            : "text-emerald-400"
                                        )}
                                      >
                                        <Clock className="w-3.5 h-3.5 shrink-0" />
                                        <span>{countdown.text}</span>
                                      </div>
                                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                        Ends: {formatIndiaDateTime(poll.end_datetime, true)}
                                      </div>
                                    </div>
                                  );
                                })()
                              ) : (
                                <div>
                                  <div className="text-xs text-slate-300 font-mono font-medium">
                                    {poll.end_datetime ? formatIndiaDateTime(poll.end_datetime, true) : '—'}
                                  </div>
                                  <div
                                    className={cn(
                                      "text-[10px] font-mono mt-0.5",
                                      status === 'draft' && endCompleted ? "text-rose-400" : "text-slate-500"
                                    )}
                                  >
                                    {status === 'closed'
                                      ? 'Concluded'
                                      : status === 'scheduled'
                                      ? 'Scheduled Deadline'
                                      : endCompleted
                                      ? 'Deadline Completed'
                                      : 'Draft Target'}
                                  </div>
                                </div>
                              )}
                            </td>

                            {isDraftView ? (
                              /* Active / Schedule Poll Button Column (Draft Polls only) */
                              <td className="px-3.5 py-3.5 whitespace-nowrap">
                                {(() => {
                                  const started = hasPollStarted(poll.start_datetime);
                                  const invalidWindow = hasInvalidPollWindow(poll.start_datetime, poll.end_datetime);
                                  const isDisabled = endCompleted || invalidWindow;
                                  return (
                                    <span
                                      className={cn("inline-block", isDisabled && "cursor-not-allowed")}
                                      title={
                                        endCompleted
                                          ? "End date & time has already passed. Edit the deadline to enable."
                                          : invalidWindow
                                          ? "Start date & time must be earlier than end date & time. Edit dates to enable."
                                          : started
                                          ? "Start time reached. Confirm to make this poll active."
                                          : `Starts ${poll.start_datetime ? formatIndiaDateTime(poll.start_datetime, true) : ''}. Confirm to schedule this poll.`
                                      }
                                    >
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={isDisabled}
                                        onClick={() => handleOpenActivate(poll)}
                                        className={cn(
                                          "gap-1.5 text-xs py-1 px-3 transition-all",
                                          isDisabled
                                            ? "text-slate-500 border-slate-700/60 bg-slate-900/50"
                                            : started
                                            ? "text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/15 hover:border-emerald-500/50 hover:text-emerald-300 shadow-sm active:scale-95"
                                            : "text-sky-400 border-sky-500/30 hover:bg-sky-500/15 hover:border-sky-500/50 hover:text-sky-300 shadow-sm active:scale-95"
                                        )}
                                      >
                                        {started ? (
                                          <>
                                            <Play className="w-3 h-3" />
                                            <span>Active Poll</span>
                                          </>
                                        ) : (
                                          <>
                                            <Clock className="w-3 h-3" />
                                            <span>Schedule Poll</span>
                                          </>
                                        )}
                                      </Button>
                                    </span>
                                  );
                                })()}
                              </td>
                            ) : (
                              <>
                                {/* Votes */}
                                <td className="px-3 py-3.5 font-mono text-xs font-bold text-white text-center whitespace-nowrap">
                                  {poll.total_votes || 0}
                                </td>

                                {/* Participation */}
                                <td className="px-3.5 py-3.5 whitespace-nowrap">
                                  <div className="flex items-center gap-2">
                                    <div className="w-14 bg-slate-800/90 rounded-full h-1.5 overflow-hidden">
                                      <div
                                        className="bg-gradient-to-r from-[#f59e0b] via-[#fb923c] to-[#ea580c] h-1.5 rounded-full"
                                        style={{ width: `${poll.participation_rate || 0}%` }}
                                      />
                                    </div>
                                    <span className="text-xs font-mono text-slate-300">{poll.participation_rate || 0}%</span>
                                  </div>
                                </td>
                              </>
                            )}

                      {/* Actions */}
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap 2xl:flex-nowrap items-center justify-end gap-1.5 min-w-[175px]">
                          {/* Active Polls: View, Edit, Resubmit, Close, Delete */}
                          {status === 'active' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleView(poll)}
                                className="text-amber-400 border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 hover:text-amber-300 gap-1 text-[11px] py-1 px-2 shadow-sm active:scale-95"
                                title="View voting results & analytics"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenEdit(poll)}
                                className="text-orange-400 border-orange-500/30 hover:bg-orange-500/15 hover:border-orange-500/50 hover:text-orange-300 gap-1 text-[11px] py-1 px-2 shadow-sm active:scale-95"
                                title="Edit poll input method and settings"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenResubmitModal(poll)}
                                className="text-amber-400 border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 hover:text-amber-300 gap-1 text-[11px] py-1 px-2 shadow-sm active:scale-95"
                                title="Allow an employee to re-submit their vote"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Resubmit</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenCloseModal(poll)}
                                className="text-orange-400 border-orange-500/30 hover:bg-orange-500/15 hover:border-orange-500/50 hover:text-orange-300 gap-1 text-[11px] py-1 px-2 shadow-sm active:scale-95"
                                title="Close this poll early before its scheduled deadline"
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Close</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenDelete(poll)}
                                className="text-rose-400 border-rose-500/30 hover:bg-rose-500/15 hover:border-rose-500/50 hover:text-rose-300 gap-1 text-[11px] py-1 px-2 shadow-sm active:scale-95"
                                title="Delete this poll with confirmation"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </Button>
                            </>
                          )}

                          {/* Scheduled Polls: Edit, Delete */}
                          {status === 'scheduled' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenEdit(poll)}
                                className="text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/15 hover:border-indigo-500/50 hover:text-indigo-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                                title="Edit scheduled poll"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenDelete(poll)}
                                className="text-rose-400 border-rose-500/30 hover:bg-rose-500/15 hover:border-rose-500/50 hover:text-rose-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                                title="Delete scheduled poll"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </Button>
                            </>
                          )}

                          {/* Draft Polls: Edit, Delete */}
                          {status === 'draft' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenEdit(poll)}
                                className="text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/15 hover:border-indigo-500/50 hover:text-indigo-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                                title="Edit draft poll"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenDelete(poll)}
                                className="text-rose-400 border-rose-500/30 hover:bg-rose-500/15 hover:border-rose-500/50 hover:text-rose-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                                title="Delete draft poll"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </Button>
                            </>
                          )}

                          {/* Closed Polls: View, Delete */}
                          {status === 'closed' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleView(poll)}
                                className="text-sky-400 border-sky-500/30 hover:bg-sky-500/15 hover:border-sky-500/50 hover:text-sky-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                                title="View voting results & analytics"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenDelete(poll)}
                                className="text-rose-400 border-rose-500/30 hover:bg-rose-500/15 hover:border-rose-500/50 hover:text-rose-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                                title="Delete closed poll record"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

                {/* 10 Records Pagination */}
                <Pagination
                  currentPage={pollPage}
                  totalItems={filteredPolls.length}
                  pageSize={POLL_PAGE_SIZE}
                  onPageChange={setPollPage}
                  itemLabel="polls"
                />
              </>
            );
          })()
        )}
      </Card>

      {/* ========================================================================= */}
      {/* MODAL 1: EDIT POLL (Input Method & Details) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingPoll(null);
        }}
        title={editingPoll ? `Edit Poll: ${editingPoll.title}` : 'Edit Poll'}
        description="Update poll input method, options, and operational parameters"
        maxWidth="xl"
      >
        {editingPoll && (
          <form onSubmit={handleSaveEdit} className="space-y-4 text-xs text-slate-300">
            {editError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            {/* Poll Title */}
            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Poll Title *
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="e.g. Choose Annual Outing Destination"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            {/* Context Description */}
            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Context Description
              </label>
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Provide voting context, guidelines, or instructions..."
                rows={4}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500 whitespace-pre-wrap"
              />
            </div>

            {/* Type & Visibility Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Voting Input Method
                </label>
                <select
                  value={editVotingType}
                  onChange={(e) => handleEditVotingTypeChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
                >
                  <option value="single_choice">Single Choice (Radio)</option>
                  <option value="multiple_choice">Multiple Choice (Checkboxes)</option>
                  <option value="yes_no">Yes / No</option>
                  <option value="rating">Rating (Scale 1 to 10)</option>
                  <option value="ranked_choice">Ranked Choice (Priority Ordering)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Results Visibility
                </label>
                <select
                  value={editResultsVisibility}
                  onChange={(e) => setEditResultsVisibility(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500"
                >
                  <option value="always">Always Live</option>
                  <option value="after_voting">After Employee Votes</option>
                  <option value="after_closing">Only After Poll Closes</option>
                  <option value="admin_only">Admin Only (Hidden from Voters)</option>
                </select>
              </div>
            </div>

            {/* Start and End Times (IST) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Start Date & Time (IST)
                </label>
                <input
                  type="datetime-local"
                  value={editStartDatetime}
                  onChange={(e) => setEditStartDatetime(e.target.value)}
                  disabled={editingPoll.status === 'active'}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed [color-scheme:dark]"
                  required
                />
                {editingPoll.status === 'active' && (
                  <p className="text-[10px] text-amber-400 flex items-center gap-1 mt-0.5">
                    <Lock className="w-3 h-3" /> Locked because this poll is already active.
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  End Date & Time (IST)
                </label>
                <input
                  type="datetime-local"
                  value={editEndDatetime}
                  onChange={(e) => setEditEndDatetime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500 [color-scheme:dark]"
                  required
                />
              </div>
            </div>

            {/* Audience Privacy Setting */}
            <div className="pt-2 border-t border-slate-800">
              <PollAudienceSelector
                targetAudience={editTargetAudience}
                onTargetAudienceChange={setEditTargetAudience}
                selectedEmployeeIds={editTargetedEmployeeIds}
                onSelectedEmployeeIdsChange={setEditTargetedEmployeeIds}
                employees={employees}
                loadingEmployees={loadingEmployees}
                compact
              />
            </div>

            {/* Options Editing (Always Editable) */}
            {['single_choice', 'multiple_choice', 'yes_no', 'ranked_choice'].includes(editVotingType) && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    <span>Ballot Options</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold normal-case tracking-normal bg-amber-500/14 text-amber-400 border border-amber-500/25">
                      <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                      {editThemeMeta.badgeLabel || 'Auto Visuals'}
                    </span>
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      aria-label="Edit Poll Option Selection Type"
                      value={editSelectionMode}
                      onChange={(e) => handleEditSelectionModeChange(e.target.value as PollSelectionMode)}
                      className="v32-input px-2.5 py-1 bg-[#121316] border border-amber-500/35 rounded-lg text-[11px] font-semibold text-amber-400 focus:outline-none focus:border-orange-500 cursor-pointer"
                    >
                      {POLL_SELECTION_OPTIONS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    {editVotingType !== 'yes_no' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleAddOption}
                        className="text-[11px] py-1 px-2.5 h-auto gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Option</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {editOptions.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-5 text-right font-mono text-slate-500 text-xs">{i + 1}.</span>
                      <OptionThumbnail
                        src={getEditOptionImage(opt.id ?? i)}
                        alt={opt.text || `Option ${i + 1}`}
                        size="xs"
                        onError={() => markEditImageFailed(opt.id ?? i)}
                      />
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => handleOptionChange(i, e.target.value)}
                        placeholder={`Option ${i + 1}`}
                        disabled={editVotingType === 'yes_no'}
                        className="flex-1 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-white text-xs focus:outline-none focus:border-blue-500 disabled:opacity-60"
                        required
                      />
                      {editVotingType !== 'yes_no' && editOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(i)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                          title="Remove option"
                        >
                          <Trash className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Existing Votes Resubmit Handling */}
            {(editingPoll.total_votes || 0) > 0 && (() => {
              const structuralChanged = hasPollStructuralChange(editingPoll);
              const checked = structuralChanged || resetVotesOnSave;
              return (
                <div
                  className={cn(
                    "p-3 rounded-xl border text-xs space-y-2",
                    checked
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                      : "bg-slate-950/70 border-slate-800 text-slate-300"
                  )}
                >
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={structuralChanged}
                      onChange={(e) => setResetVotesOnSave(e.target.checked)}
                      className="mt-0.5 rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-amber-500 disabled:opacity-80"
                    />
                    <span className="leading-relaxed">
                      <strong>Allow {editingPoll.total_votes} voted employee(s) to re-submit</strong>
                      <span className="block text-[11px] text-slate-400 mt-0.5">
                        {structuralChanged
                          ? 'Voting input method or ballot options were modified — prior votes will be automatically cleared on save so all employees can vote fresh.'
                          : 'Optional: Check this to reset previously recorded votes so polled users can vote again as a fresh poll.'}
                      </span>
                    </span>
                  </label>
                </div>
              );
            })()}

            {/* Modal Actions */}
            <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingPoll(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={editLoading} className="gap-1.5">
                <Edit3 className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 2: RESUBMIT VOTE FOR PARTICULAR USER (Employee Voter Records) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isResubmitModalOpen}
        onClose={() => {
          setIsResubmitModalOpen(false);
          setResubmitPoll(null);
        }}
        title={resubmitPoll ? `Employee Voter Records & Re-submit - ${resubmitPoll.title}` : 'Employee Voter Records'}
        description="Select an employee to reset their vote record and permit them to re-submit"
        maxWidth="xl"
      >
        <div className="space-y-4 text-xs text-slate-300">
          {/* Header search bar inside modal */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-800">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search voter by name or employee ID..."
                value={voterSearch}
                onChange={(e) => setVoterSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <span className="text-xs text-slate-400 font-mono shrink-0">
              Total Voters: <strong className="text-white">{resubmitVoters.length}</strong>
            </span>
          </div>

          {votersLoading ? (
            <div className="py-10 text-center text-slate-400 space-y-2">
              <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p>Loading employee voter records...</p>
            </div>
          ) : filteredVoters.length === 0 ? (
            <div className="py-12 text-center text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800">
              <Sparkles className="w-8 h-8 text-slate-600 mx-auto mb-2 opacity-50" />
              <p className="font-semibold text-slate-300">No voter records found</p>
              <p className="text-[11px] text-slate-500 mt-1">
                {voterSearch ? 'No voters match your search query.' : 'No employees have cast a ballot for this poll yet.'}
              </p>
            </div>
          ) : (
            <>
              <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/50">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase tracking-wider text-[10px] font-semibold sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Emp ID</th>
                    <th className="px-4 py-2.5">Employee Name</th>
                    <th className="px-4 py-2.5">Selection(s)</th>
                    <th className="px-4 py-2.5">Voted At</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {paginatedVoters.map((voter: any) => (
                    <tr key={voter.employee_pk} className="hover:bg-slate-900/60 transition-colors">
                      <td className="px-3 py-2.5 font-mono text-amber-400 whitespace-nowrap">
                        <span className="bg-amber-500/12 border border-amber-500/25 px-2 py-0.5 rounded">
                          {voter.employee_id}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-white whitespace-nowrap">
                        {voter.employee_name}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1 max-w-[180px]">
                          {voter.selections.map((sel: string, sIdx: number) => (
                            <span
                              key={sIdx}
                              className="px-2 py-0.5 rounded text-[11px] bg-orange-500/14 border border-orange-500/30 text-orange-400 inline-block font-medium"
                            >
                              {sel}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {formatIndiaDateTime(voter.voted_at, true)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handlePromptReset(voter)}
                          className="text-amber-400 border-amber-500/30 hover:bg-amber-500/15 hover:border-amber-500/50 hover:text-amber-300 gap-1 text-xs py-1 px-2.5 shadow-sm active:scale-95"
                          title="Allow this employee to re-submit"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Allow Re-submit</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

              <Pagination
                currentPage={voterPage}
                totalItems={filteredVoters.length}
                pageSize={VOTER_PAGE_SIZE}
                onPageChange={setVoterPage}
                itemLabel="voters"
              />
            </>
          )}

          <div className="pt-2 flex justify-end border-t border-slate-800">
            <Button
              variant="outline"
              onClick={() => {
                setIsResubmitModalOpen(false);
                setResubmitPoll(null);
              }}
            >
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* ========================================================================= */}
      {/* SUB-MODAL: CONFIRM RESET FOR PARTICULAR USER */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isConfirmResetOpen}
        onClose={() => {
          setIsConfirmResetOpen(false);
          setSelectedVoterForReset(null);
        }}
        title="Allow Employee to Re-Submit Vote"
        description="Prior voting record will be permanently deleted"
        maxWidth="md"
      >
        {selectedVoterForReset && (
          <div className="space-y-4 text-xs text-slate-300">
            {resetError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            <p>
              Are you sure you want to allow{' '}
              <span className="font-bold text-white">{selectedVoterForReset.employee_name}</span> (
              <span className="text-blue-400 font-mono">{selectedVoterForReset.employee_id}</span>) to re-submit their
              vote for this poll?
            </p>

            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
              <span className="text-slate-400 text-xs block">Current Selection to be Deleted:</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedVoterForReset.selections.map((s: string, idx: number) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-slate-800 text-white font-medium text-xs">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
              <Button
                variant="outline"
                onClick={() => {
                  setIsConfirmResetOpen(false);
                  setSelectedVoterForReset(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleExecuteReset}
                isLoading={resetLoading}
                className="gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm & Allow Re-submit</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 3: DELETE POLL CONFIRMATION */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeletingPoll(null);
        }}
        title="Delete Poll Confirmation"
        description="Permanent removal warning"
        maxWidth="md"
      >
        {deletingPoll && (
          <div className="space-y-4 text-xs text-slate-300">
            {deleteError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-start gap-3 text-rose-300">
              <ShieldAlert className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-white text-sm">
                  Delete &quot;{deletingPoll.title}&quot;?
                </p>
                <p className="text-xs text-rose-300/90 leading-relaxed">
                  This action is permanent and cannot be undone. All ballot options, registered employee votes, and
                  analytics will be irreversibly removed.
                </p>
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
              <Button
                variant="outline"
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setDeletingPoll(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDelete}
                isLoading={deleteLoading}
                className="gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Poll</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 4: ACTIVATE / SCHEDULE DRAFT POLL CONFIRMATION */}
      {/* ========================================================================= */}
      {(() => {
        const endCompleted = activatingPoll ? isPollEndCompleted(activatingPoll.end_datetime) : false;
        const started = activatingPoll ? hasPollStarted(activatingPoll.start_datetime) : true;
        const countdown = activatingPoll ? getEndedAtCountdown(activatingPoll.end_datetime) : null;

        return (
          <Modal
            isOpen={isActivateModalOpen}
            onClose={() => {
              setIsActivateModalOpen(false);
              setActivatingPoll(null);
            }}
            title={started ? 'Activate Draft Poll' : 'Schedule Draft Poll'}
            description="Confirm poll start & end schedule before publishing"
            maxWidth="md"
          >
            {activatingPoll && (
              <div className="space-y-4 text-xs text-slate-300">
                {activateError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{activateError}</span>
                  </div>
                )}

                <div
                  className={cn(
                    "p-3.5 rounded-xl border flex items-start gap-3",
                    endCompleted
                      ? "bg-rose-500/10 border-rose-500/20 text-rose-300"
                      : started
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
                      : "bg-sky-500/10 border-sky-500/20 text-sky-300"
                  )}
                >
                  {endCompleted ? (
                    <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
                  ) : started ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400 mt-0.5" />
                  ) : (
                    <Clock className="w-5 h-5 shrink-0 text-sky-400 mt-0.5" />
                  )}
                  <div className="space-y-1.5 flex-1">
                    <p className="font-bold text-white text-sm">
                      {started ? 'Activate' : 'Schedule'} &quot;{activatingPoll.title}&quot;?
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {endCompleted
                        ? 'The poll end date and time has already passed compared to the current time. Update the deadline before publishing.'
                        : started
                        ? 'The start date & time has already started and the end deadline is still active. Confirming will immediately make this an Active Poll.'
                        : 'The start date & time is in the future and the end deadline is valid. Confirming will move this poll to Scheduled Polls until launch.'}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 font-mono text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Current Time (IST):</span>
                    <span className="text-slate-200">{formatIndiaDateTime(new Date(nowMs).toISOString(), true)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Start Date &amp; Time (IST):</span>
                    <span className={cn("font-semibold", started ? "text-emerald-400" : "text-sky-400")}>
                      {activatingPoll.start_datetime ? formatIndiaDateTime(activatingPoll.start_datetime, true) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">End Date &amp; Time (IST):</span>
                    <span className="text-white font-semibold">
                      {activatingPoll.end_datetime ? formatIndiaDateTime(activatingPoll.end_datetime, true) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                    <span className="text-slate-400">Time Remaining:</span>
                    <span className={cn("font-bold", endCompleted ? "text-rose-400" : "text-emerald-400")}>
                      {endCompleted ? 'Completed / Expired' : countdown?.text}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Target Status:</span>
                    <span
                      className={cn(
                        "font-bold",
                        endCompleted ? "text-rose-400" : started ? "text-emerald-400" : "text-sky-400"
                      )}
                    >
                      {endCompleted ? 'Expired (Cannot Publish)' : started ? 'Active Poll (Started)' : 'Scheduled Poll (Upcoming)'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setIsActivateModalOpen(false);
                      setActivatingPoll(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    disabled={endCompleted}
                    onClick={handleConfirmActivate}
                    isLoading={activateLoading}
                    className={cn(
                      "gap-1.5",
                      started
                        ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/20"
                        : "bg-sky-600 hover:bg-sky-500 shadow-sky-500/20"
                    )}
                  >
                    {started ? (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Make Active Poll</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Schedule Poll</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </Modal>
        );
      })()}

      {/* ========================================================================= */}
      {/* MODAL 5: CLOSE ACTIVE POLL EARLY CONFIRMATION */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isCloseModalOpen}
        onClose={() => {
          setIsCloseModalOpen(false);
          setClosingPoll(null);
        }}
        title="Close Active Poll Early"
        description="Stop accepting new ballots and conclude this poll immediately"
        maxWidth="md"
      >
        {closingPoll && (
          <div className="space-y-4 text-xs text-slate-300">
            {closeError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{closeError}</span>
              </div>
            )}

            <div className="p-3.5 bg-orange-500/10 border border-orange-500/20 rounded-xl flex items-start gap-3">
              <XCircle className="w-5 h-5 shrink-0 text-orange-400 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-white text-sm">
                  Close &ldquo;{closingPoll.title}&rdquo; now?
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Closing this poll prior to its deadline will immediately stop employees from casting votes and move it to <strong>Closed Polls</strong>. Existing votes remain preserved.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 font-mono text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Votes Recorded:</span>
                <span className="text-white font-bold">
                  {closingPoll.total_votes || 0} ({closingPoll.participation_rate || 0}%)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Scheduled End (IST):</span>
                <span className="text-slate-200">
                  {closingPoll.end_datetime ? formatIndiaDateTime(closingPoll.end_datetime, true) : '—'}
                </span>
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-800">
              <Button
                variant="outline"
                onClick={() => {
                  setIsCloseModalOpen(false);
                  setClosingPoll(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmClosePoll}
                isLoading={closeLoading}
                className="gap-1.5 bg-orange-600 hover:bg-orange-500 shadow-orange-500/20"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Close Poll Now</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

// Dedicated Page Components for each button / section
export const AllPollsPage: React.FC = () => <PollStatusPage section="all" />;
export const ActivePollsPage: React.FC = () => <PollStatusPage section="active" />;
export const ScheduledPollsPage: React.FC = () => <PollStatusPage section="scheduled" />;
export const DraftPollsPage: React.FC = () => <PollStatusPage section="draft" />;
export const ClosedPollsPage: React.FC = () => <PollStatusPage section="closed" />;
