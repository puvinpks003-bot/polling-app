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
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>
      </div>

      <div>
        <h1 className="text-2xl font-black tracking-tight text-white">Create New Company Poll</h1>
        <p className="text-sm text-slate-400">Configure survey parameters, targeting, options, and privacy rules</p>
      </div>

      {error && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-xs text-rose-400">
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
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
            Description & Context
          </label>
          <textarea
            rows={5}
            placeholder="Explain why this poll matters and how employee feedback will be applied..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-950/70 border border-slate-800 rounded-lg text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 whitespace-pre-wrap"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Voting Type
            </label>
            <select
              value={votingType}
              onChange={(e) => handleVotingTypeChange(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-950/70 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="single_choice">Single Choice (1 Option)</option>
              <option value="multiple_choice">Multiple Choice (Multiple Options)</option>
              <option value="yes_no">Yes / No</option>
              <option value="rating">Rating Poll (Scale 1 to 10)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Results Visibility for Employees
            </label>
            <select
              value={resultsVisibility}
              onChange={(e) => setResultsVisibility(e.target.value as any)}
              className="w-full px-3.5 py-2.5 bg-slate-950/70 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-blue-500"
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
            className="[color-scheme:dark]"
          />
          <Input
            label="End Date & Time (IST - Indian Standard Time)"
            type="datetime-local"
            value={endDatetime}
            onChange={(e) => setEndDatetime(e.target.value)}
            className="[color-scheme:dark]"
          />
        </div>

        {/* Audience Privacy Settings (WhatsApp Status style) */}
        <div className="pt-4 border-t border-slate-800">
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
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                  <span>Poll Options</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/15 text-sky-300 border border-blue-400/30">
                    <Sparkles className="w-2.5 h-2.5 text-sky-400" />
                    {themeMeta.badgeLabel || selectedModeMeta.label}
                  </span>
                </h4>
                <p className="text-xs text-slate-400">{selectedModeMeta.helperText}</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label htmlFor="poll-option-selection-mode" className="sr-only">
                  Poll Option Selection Type
                </label>
                <select
                  id="poll-option-selection-mode"
                  value={selectionMode}
                  onChange={(e) => handleSelectionModeChange(e.target.value as PollSelectionMode)}
                  className="px-3 py-1.5 bg-slate-950/90 border border-blue-500/40 rounded-lg text-xs font-semibold text-sky-200 focus:outline-none focus:border-blue-400 cursor-pointer"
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
                <div key={idx} className="flex items-center gap-2.5">
                  <span className="w-6 text-center text-xs font-bold text-slate-500">{idx + 1}</span>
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
                    className="flex-1 px-3.5 py-2 bg-slate-950/70 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                  {votingType !== 'yes_no' && options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="p-2 text-slate-500 hover:text-rose-400 cursor-pointer"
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
        <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2.5 sm:gap-3">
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
