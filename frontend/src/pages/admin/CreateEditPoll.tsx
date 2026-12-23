import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { employeeApi, pollApi } from '../../lib/api';
import { Employee, TargetAudience } from '../../types';
import { getKolkataDatetimeLocalString, toKolkataIsoString } from '../../lib/date';
import { validatePollForm } from '../../lib/pollValidation';
import { Button, Input, Card, Badge } from '../../components/ui';
import { PollAudienceSelector } from '../../components/poll/PollAudienceSelector';
import { OptionThumbnail } from '../../components/poll/OptionThumbnail';
import { usePollOptionImages } from '../../hooks/usePollOptionImages';
import {
  POLL_SELECTION_OPTIONS,
  PollSelectionMode,
  getNextOptionsForSelectionMode,
  selectionModeToCategoryName,
} from '../../lib/movieTheme';
import {
  Plus,
  Trash2,
  ArrowLeft,
  Sparkles,
  Lightbulb,
  Eye,
  Calendar,
  Users,
} from 'lucide-react';

export const CreateEditPoll: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [votingType, setVotingType] = useState<
    'single_choice' | 'multiple_choice' | 'yes_no' | 'rating'
  >('single_choice');
  const [allowComments, setAllowComments] = useState(true);
  const [resultsVisibility, setResultsVisibility] = useState<
    'always' | 'after_voting' | 'after_closing' | 'admin_only'
  >('after_voting');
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
        options:
          votingType === 'rating'
            ? [{ text: 'Rating (1-10)' }]
            : options.filter((o) => o.text.trim() !== ''),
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

  const validOptions = options.filter((o) => o.text.trim() !== '');
  const audienceLabel =
    targetAudience === 'all'
      ? `All active (${employees.length})`
      : targetAudience === 'selected_employees'
      ? `${targetedEmployeeIds.length} selected`
      : targetAudience === 'excluded_employees'
      ? `${Math.max(0, employees.length - targetedEmployeeIds.length)} eligible`
      : 'Department';

  return (
    <div className="space-y-4">
      {/* Compact V32 Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">Create Poll</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Create a new company poll. You can edit details before publishing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin/polls/all')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-500/10 hover:bg-zinc-500/18 border border-white/[0.08] text-xs font-semibold text-zinc-300 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Polls</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-500/12 border border-rose-500/30 rounded-xl text-xs text-rose-300 font-medium">
          {error}
        </div>
      )}

      {/* Dashboard V32 2-Column Add Product Style Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Main Form Card (8 cols) */}
        <Card className="lg:col-span-8 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <h2 className="text-[15px] font-bold text-white">Poll details</h2>
            <Badge variant="amber">{themeMeta.badgeLabel || selectedModeMeta.label}</Badge>
          </div>

          <Input
            label="Poll title"
            placeholder="e.g. Friday Team Movie Outing"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Description &amp; context
            </label>
            <textarea
              rows={4}
              placeholder="Explain why this poll matters and how votes will be used..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="v32-input w-full px-3.5 py-2.5 bg-[#121316] border border-white/[0.09] rounded-xl text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20 transition-all whitespace-pre-wrap"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Voting type
              </label>
              <select
                value={votingType}
                onChange={(e) => handleVotingTypeChange(e.target.value)}
                className="v32-input w-full px-3.5 py-2.5 bg-[#121316] border border-white/[0.09] rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20 transition-all cursor-pointer"
              >
                <option value="single_choice">Single Choice (1 Option)</option>
                <option value="multiple_choice">Multiple Choice (Multiple)</option>
                <option value="yes_no">Yes / No</option>
                <option value="rating">Rating Poll (1 to 10)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Results visibility
              </label>
              <select
                value={resultsVisibility}
                onChange={(e) => setResultsVisibility(e.target.value as any)}
                className="v32-input w-full px-3.5 py-2.5 bg-[#121316] border border-white/[0.09] rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20 transition-all cursor-pointer"
              >
                <option value="after_voting">After Voting (Recommended)</option>
                <option value="always">Always Visible (Live)</option>
                <option value="after_closing">After Poll Closes</option>
                <option value="admin_only">Admin Only</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Start date & time (IST)"
              type="datetime-local"
              value={startDatetime}
              onChange={(e) => setStartDatetime(e.target.value)}
              className="[color-scheme:dark]"
            />
            <Input
              label="End date & time (IST)"
              type="datetime-local"
              value={endDatetime}
              onChange={(e) => setEndDatetime(e.target.value)}
              className="[color-scheme:dark]"
            />
          </div>

          {/* Allow Comments Toggle (styled like Status toggle in V32) */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-zinc-500/[0.06] border border-white/[0.07]">
            <div>
              <p className="text-xs font-bold text-white">Allow employee comments</p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Let voters share quick feedback under the poll.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowComments}
              onClick={() => setAllowComments((v) => !v)}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                allowComments ? 'bg-orange-500' : 'bg-zinc-600'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  allowComments ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Audience Targeting */}
          <div className="pt-4 border-t border-white/[0.07]">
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
            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                    <span>Poll Options</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/14 text-amber-400 border border-amber-500/25">
                      <Sparkles className="w-2.5 h-2.5" />
                      {themeMeta.badgeLabel || selectedModeMeta.label}
                    </span>
                  </h4>
                  <p className="text-[11px] text-zinc-400 mt-0.5">{selectedModeMeta.helperText}</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <label htmlFor="poll-option-selection-mode" className="sr-only">
                    Poll Option Selection Type
                  </label>
                  <select
                    id="poll-option-selection-mode"
                    value={selectionMode}
                    onChange={(e) => handleSelectionModeChange(e.target.value as PollSelectionMode)}
                    className="v32-input px-3 py-1.5 bg-[#121316] border border-white/[0.1] rounded-xl text-xs font-semibold text-amber-300 focus:outline-none focus:border-orange-500/60 cursor-pointer"
                  >
                    {POLL_SELECTION_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  {votingType !== 'yes_no' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAddOption}
                      className="gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Option
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {options.map((opt, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-zinc-500/[0.06] border border-white/[0.07] hover:border-orange-500/35 transition-colors"
                  >
                    <span className="w-6 text-center text-xs font-bold text-zinc-400 font-mono">
                      {idx + 1}
                    </span>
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
                      className="v32-input flex-1 px-3 py-2 bg-[#121316] border border-white/[0.09] rounded-xl text-sm text-zinc-100 focus:outline-none focus:border-orange-500/60 focus:ring-2 focus:ring-orange-500/20"
                    />
                    {votingType !== 'yes_no' && options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        aria-label={`Remove option ${idx + 1}`}
                        className="p-2 text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Actions Footer */}
          <div className="pt-4 border-t border-white/[0.07] flex flex-wrap items-center justify-end gap-2.5">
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
              Publish Poll
            </Button>
          </div>
        </Card>

        {/* Right Sticky Sidebar: Preview + Tips (4 cols — exact V32 Add Product layout) */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-[92px]">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-white flex items-center gap-2">
                <Eye className="w-4 h-4 text-orange-400" />
                <span>Preview</span>
              </h3>
              <Badge variant="emerald">Live</Badge>
            </div>

            {/* Thumbnail Strip */}
            <div className="rounded-xl bg-zinc-500/[0.07] border border-white/[0.07] p-3 min-h-[112px] flex items-center justify-center">
              {votingType === 'rating' ? (
                <div className="text-center">
                  <Sparkles className="w-6 h-6 text-amber-400 mx-auto mb-1" />
                  <p className="text-xs font-bold text-white">1–10 Rating Scale</p>
                  <p className="text-[10px] text-zinc-400 mt-0.5">Interactive score slider</p>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {options
                    .map((opt, originalIdx) => ({ opt, originalIdx }))
                    .filter(({ opt }) => opt.text.trim() !== '')
                    .map(({ opt, originalIdx }) => (
                      <div
                        key={originalIdx}
                        className="w-14 h-14 rounded-lg overflow-hidden border border-white/10 bg-zinc-800/60 shrink-0"
                        title={opt.text}
                      >
                        <OptionThumbnail
                          src={getOptionImage(originalIdx)}
                          alt={opt.text}
                          size="md"
                          onError={() => markImageFailed(originalIdx)}
                          className="w-full h-full sm:w-full sm:h-full rounded-none ring-0"
                        />
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[14px] font-bold text-white leading-snug break-words">
                  {title.trim() || 'Untitled Poll'}
                </p>
                <span className="text-[11px] font-mono font-bold text-orange-400 shrink-0">
                  {votingType === 'rating' ? '1–10' : `${validOptions.length} opt`}
                </span>
              </div>
              <p className="text-xs text-zinc-400 line-clamp-3 leading-relaxed">
                {description.trim() ||
                  'Add a brief description so employees understand what they are voting on.'}
              </p>
            </div>

            <div className="pt-3 border-t border-white/[0.06] space-y-2 text-[11px]">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-zinc-500" />
                  Audience
                </span>
                <span className="font-semibold text-zinc-200">{audienceLabel}</span>
              </div>
              <div className="flex items-center justify-between text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                  Closes (IST)
                </span>
                <span className="font-mono font-semibold text-zinc-200">
                  {(() => {
                    if (!endDatetime || !endDatetime.includes('T')) return '—';
                    const [datePart, timePart] = endDatetime.split('T');
                    const [y, m, d] = datePart.split('-');
                    return y && m && d ? `${d}-${m}-${y} ${timePart}` : endDatetime.replace('T', ' ');
                  })()}
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-[14px] font-bold text-white flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-400" />
              <span>Tips</span>
            </h3>
            <ul className="space-y-2 text-[11.5px] text-zinc-400 leading-relaxed list-disc pl-4">
              <li>Short, clear poll titles earn higher voter participation across teams.</li>
              <li>Pick a selection type (Movie, Hotel, Food) to auto-match rich option thumbnails.</li>
              <li>Set results visibility to &ldquo;After Voting&rdquo; to keep choices unbiased.</li>
              <li>Save as Draft first if you want to review options and schedule before launch.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
};
