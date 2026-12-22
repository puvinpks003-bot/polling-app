import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { employeeApi, pollApi } from '../../lib/api';
import { Employee, TargetAudience } from '../../types';
import { getKolkataDatetimeLocalString, toKolkataIsoString } from '../../lib/date';
import { validatePollForm } from '../../lib/pollValidation';
import { Button, Input, Card } from '../../components/ui';
import { PollAudienceSelector } from '../../components/poll/PollAudienceSelector';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import {
  POLL_SELECTION_OPTIONS,
  PollSelectionMode,
  getNextOptionsForSelectionMode,
  selectionModeToCategoryName,
} from '../../lib/movieTheme';
import { Plus, Trash2, ArrowLeft, Sparkles } from 'lucide-react';

export const CreateEditPoll: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [votingType, setVotingType] = useState<'single_choice' | 'multiple_choice' | 'yes_no' | 'rating'>('single_choice');
  const [allowComments, setAllowComments] = useState(true);
  const [resultsVisibility, setResultsVisibility] = useState<'always' | 'after_voting' | 'after_closing' | 'admin_only'>('after_voting');
  const [targetAudience, setTargetAudience] = useState<TargetAudience>('all');
  const [targetedEmployeeIds, setTargetedEmployeeIds] = useState<number[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);

  useEffect(() => {
    employeeApi
      .list({ is_active: true })
      .then((list) => setEmployees(list))
      .catch((err) => console.error('Failed to load employees:', err))
      .finally(() => setLoadingEmployees(false));
  }, []);

  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [startDatetime, setStartDatetime] = useState(getKolkataDatetimeLocalString(now));
  const [endDatetime, setEndDatetime] = useState(getKolkataDatetimeLocalString(nextWeek));

  const [options, setOptions] = useState<{ text: string }[]>([
    { text: 'Option 1' },
    { text: 'Option 2' },
  ]);
  const [selectionMode, setSelectionMode] = useState<PollSelectionMode>('movie_selection');

  const selectedModeMeta =
    POLL_SELECTION_OPTIONS.find((item) => item.value === selectionMode) || POLL_SELECTION_OPTIONS[0];

  const { themeMeta, getOptionImage, markImageFailed } = usePollOptionImages(
    {
      title,
      description,
      selection_mode: selectionMode,
      voting_type: votingType,
      options,
    },
    450
  );

  const handleVotingTypeChange = (type: any) => {
    setVotingType(type);
    if (type === 'yes_no') {
      setSelectionMode('confirmation_selection');
      setOptions([{ text: 'Yes' }, { text: 'No' }]);
    } else if (type === 'rating') {
      setOptions([{ text: 'Rate on scale 1 to 10' }]);
    } else if (options.length < 2) {
      setOptions([{ text: 'Option 1' }, { text: 'Option 2' }]);
    }
  };

  const handleSelectionModeChange = (nextMode: PollSelectionMode) => {
    setSelectionMode(nextMode);
    if (nextMode !== 'confirmation_selection' && votingType === 'yes_no') {
      setVotingType('single_choice');
    }
    const nextOptions = getNextOptionsForSelectionMode(nextMode, options);
    if (nextOptions) {
      setOptions(nextOptions);
    }
  };

  const handleAddOption = () => {
    setOptions([...options, { text: `Option ${options.length + 1}` }]);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions(options.filter((_, i) => i !== index));
  };

  const handleOptionTextChange = (index: number, text: string) => {
    const updated = [...options];
    updated[index].text = text;
    setOptions(updated);
  };

  const handleSubmit = async (publishDirectly: boolean) => {
    setError(null);
    const validationErr = validatePollForm({
      title,
      votingType,
      options,
      startDatetime,
      endDatetime,
      requireFutureEnd: publishDirectly,
      targetAudience,
      targetedEmployeeIds,
      activeEmployeeCount: employees.filter((e) => e.is_active).length,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setLoading(true);
    try {
      const payload: any = {
        title,
        description,
        category: null,
        new_category_name: selectionModeToCategoryName(selectionMode),
        voting_type: votingType,
        target_audience: targetAudience,
        targeted_departments: [],
        targeted_employees:
          targetAudience === 'selected_employees' || targetAudience === 'excluded_employees'
            ? targetedEmployeeIds
            : [],
        anonymous_voting: false,
        allow_comments: allowComments,
        results_visibility: resultsVisibility,
        start_datetime: toKolkataIsoString(startDatetime),
        end_datetime: toKolkataIsoString(endDatetime),
        status: publishDirectly ? 'active' : 'draft',
        options: votingType === 'rating' ? [{ text: 'Rating (1-10)' }] : options.filter(o => o.text.trim() !== ''),
      };

      const poll = await pollApi.create(payload);
      if (publishDirectly) {
        await pollApi.publish(poll.id);
      }
      navigate('/admin');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create poll. Please check fields.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/admin')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-[#0d261f]/90 border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-xs font-semibold text-[#3a544b] dark:text-[#b2d3c8] hover:text-[#0b241e] dark:hover:text-white transition-all cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#197a5a] dark:text-[#9ef5d8]" />
          <span>Back to Dashboard</span>
        </button>
      </div>

      <div className="relative overflow-hidden rounded-[26px] forest-hero p-6 text-white">
        <div className="pointer-events-none absolute -top-20 right-12 w-56 h-56 rounded-full bg-[#b8fee6]/12 blur-3xl" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] border border-[#b8fee6]/20 text-[11px] font-bold text-[#b8fee6] uppercase tracking-wider mb-2.5">
            <Sparkles className="w-3 h-3 text-[#f4be96]" />
            <span>Poll Builder</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Create New{' '}
            <span
              className="italic font-semibold text-[#b8fee6]"
              style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
            >
              Company Poll
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-[#bdd8cf] mt-1">
            Configure survey parameters, audience targeting, rich option visuals, and schedule windows
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/25 rounded-xl text-xs text-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Main Settings Card */}
      <Card className="p-6 space-y-5">
        <Input
          label="Poll Title"
          placeholder="e.g. Q4 Company Strategy & Culture Feedback"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <div className="space-y-1.5">
          <label className="block text-xs font-bold uppercase tracking-wider text-[#3a544b] dark:text-[#9ec2b6]">
            Description & Context
          </label>
          <textarea
            rows={5}
            placeholder="Explain why this poll matters and how employee feedback will be applied..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-white/90 dark:bg-[#071a15]/85 border border-[#0b241e]/14 dark:border-[#b8fee6]/16 rounded-xl text-sm text-[#0b241e] dark:text-[#ecf7f2] placeholder:text-[#789088] focus:outline-none focus:border-[#28a97d] focus:ring-2 focus:ring-[#28a97d]/20 transition-all whitespace-pre-wrap"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#3a544b] dark:text-[#9ec2b6]">
              Voting Type
            </label>
            <select
              value={votingType}
              onChange={(e) => handleVotingTypeChange(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white/90 dark:bg-[#071a15]/85 border border-[#0b241e]/14 dark:border-[#b8fee6]/16 rounded-xl text-sm text-[#0b241e] dark:text-[#ecf7f2] focus:outline-none focus:border-[#28a97d] focus:ring-2 focus:ring-[#28a97d]/20 transition-all cursor-pointer"
            >
              <option value="single_choice">Single Choice (1 Option)</option>
              <option value="multiple_choice">Multiple Choice (Multiple Options)</option>
              <option value="yes_no">Yes / No</option>
              <option value="rating">Rating Poll (Scale 1 to 10)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#3a544b] dark:text-[#9ec2b6]">
              Results Visibility for Employees
            </label>
            <select
              value={resultsVisibility}
              onChange={(e) => setResultsVisibility(e.target.value as any)}
              className="w-full px-3.5 py-2.5 bg-white/90 dark:bg-[#071a15]/85 border border-[#0b241e]/14 dark:border-[#b8fee6]/16 rounded-xl text-sm text-[#0b241e] dark:text-[#ecf7f2] focus:outline-none focus:border-[#28a97d] focus:ring-2 focus:ring-[#28a97d]/20 transition-all cursor-pointer"
            >
              <option value="after_voting">Visible After Voting (Recommended)</option>
              <option value="always">Always Visible (Real-time)</option>
              <option value="after_closing">Visible Only After Poll Closes</option>
              <option value="admin_only">Admin Only (Confidential)</option>
            </select>
          </div>
        </div>

        {/* Schedule */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Start Date & Time (IST - Indian Standard Time)"
            type="datetime-local"
            value={startDatetime}
            onChange={(e) => setStartDatetime(e.target.value)}
          />
          <Input
            label="End Date & Time (IST - Indian Standard Time)"
            type="datetime-local"
            value={endDatetime}
            onChange={(e) => setEndDatetime(e.target.value)}
          />
        </div>

        {/* Audience Privacy Settings (WhatsApp Status style) */}
        <div className="pt-4 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12">
          <PollAudienceSelector
            targetAudience={targetAudience}
            onTargetAudienceChange={setTargetAudience}
            selectedEmployeeIds={targetedEmployeeIds}
            onSelectedEmployeeIdsChange={setTargetedEmployeeIds}
            employees={employees}
            loadingEmployees={loadingEmployees}
          />
        </div>

        {/* Options Builder */}
        {votingType !== 'rating' && (
          <div className="pt-4 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h4 className="text-sm font-extrabold text-[#0b241e] dark:text-white flex items-center gap-2 flex-wrap">
                  <span>Poll Options</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#d8f7ea] text-[#0e5a42] border border-[#28a97d]/25 dark:bg-[#9ef5d8]/14 dark:text-[#9ef5d8]">
                    <Sparkles className="w-2.5 h-2.5" />
                    {themeMeta.badgeLabel || selectedModeMeta.label}
                  </span>
                </h4>
                <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-0.5">{selectedModeMeta.helperText}</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label htmlFor="poll-option-selection-mode" className="sr-only">
                  Poll Option Selection Type
                </label>
                <select
                  id="poll-option-selection-mode"
                  value={selectionMode}
                  onChange={(e) => handleSelectionModeChange(e.target.value as PollSelectionMode)}
                  className="px-3 py-1.5 bg-white/90 dark:bg-[#071a15]/85 border border-[#0b241e]/14 dark:border-[#b8fee6]/20 rounded-xl text-xs font-semibold text-[#0b241e] dark:text-[#b8fee6] focus:outline-none focus:border-[#28a97d] cursor-pointer"
                >
                  {POLL_SELECTION_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                {votingType !== 'yes_no' && (
                  <Button type="button" size="sm" variant="outline" onClick={handleAddOption} className="gap-1">
                    <Plus className="w-3.5 h-3.5" />
                    Add Option
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2.5 p-2 rounded-xl bg-[#eef5f2] dark:bg-[#071a15]/70 border border-[#0b241e]/10 dark:border-[#b8fee6]/14 hover:border-[#28a97d]/40 transition-colors">
                  <span className="w-6 text-center text-xs font-bold text-[#546d64] dark:text-[#8eb0a5] font-mono">{idx + 1}</span>
                  <OptionThumbnail
                    src={getOptionImage(idx)}
                    alt={opt.text || `Option ${idx + 1}`}
                    size="sm"
                    onError={() => markImageFailed(idx)}
                  />
                  <input
                    type="text"
                    placeholder={`Option ${idx + 1}`}
                    value={opt.text}
                    onChange={(e) => handleOptionTextChange(idx, e.target.value)}
                    disabled={votingType === 'yes_no'}
                    className="flex-1 px-3.5 py-2 bg-white dark:bg-[#0c241d] border border-[#0b241e]/12 dark:border-[#b8fee6]/16 rounded-xl text-sm text-[#0b241e] dark:text-[#ecf7f2] focus:outline-none focus:border-[#28a97d] focus:ring-2 focus:ring-[#28a97d]/20"
                  />
                  {votingType !== 'yes_no' && options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="p-2 text-[#6c837b] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions Footer */}
        <div className="pt-4 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12 flex flex-wrap items-center justify-end gap-2.5 sm:gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/admin')}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => handleSubmit(false)}
            isLoading={loading}
          >
            Save as Draft
          </Button>
          <Button
            type="button"
            onClick={() => handleSubmit(true)}
            isLoading={loading}
          >
            Publish Poll Now
          </Button>
        </div>
      </Card>
    </div>
  );
};
