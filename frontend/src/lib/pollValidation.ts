import { toKolkataIsoString } from './date';

export interface PollFormValidationInput {
  title: string;
  votingType: string;
  options: { text: string }[];
  startDatetime: string;
  endDatetime: string;
  requireFutureEnd?: boolean;
  validateOptions?: boolean;
  targetAudience?: string;
  targetedEmployeeIds?: number[];
  activeEmployeeCount?: number;
}

/**
 * Validates poll title, unique ballot choices, audience privacy selection, and schedule window.
 * Returns a human-readable error message or null when valid.
 */
export function validatePollForm({
  title,
  votingType,
  options,
  startDatetime,
  endDatetime,
  requireFutureEnd = false,
  validateOptions = true,
  targetAudience = 'all',
  targetedEmployeeIds = [],
  activeEmployeeCount,
}: PollFormValidationInput): string | null {
  if (!title.trim()) {
    return 'Poll title is required.';
  }

  if (validateOptions && votingType !== 'rating') {
    const trimmedOpts = options.map((o) => o.text.trim()).filter((t) => t.length > 0);
    if (trimmedOpts.length < 2) {
      return 'At least 2 non-empty choices are required for this poll type.';
    }
    const uniqueOpts = new Set(trimmedOpts.map((t) => t.toLowerCase()));
    if (uniqueOpts.size !== trimmedOpts.length) {
      return 'Duplicate poll options are not allowed.';
    }
  }

  if (targetAudience === 'selected_employees' && targetedEmployeeIds.length === 0) {
    return 'Please select at least one employee under "Only Share With".';
  }

  if (targetAudience === 'excluded_employees') {
    if (targetedEmployeeIds.length === 0) {
      return 'Please select at least one employee under "Restricted Employees", or choose "All Employees".';
    }
    if (typeof activeEmployeeCount === 'number' && activeEmployeeCount > 0 && targetedEmployeeIds.length >= activeEmployeeCount) {
      return 'Cannot restrict all active employees — at least one eligible employee must remain.';
    }
  }

  if (!startDatetime || !endDatetime) {
    return 'Both start date/time and end date/time are required.';
  }

  const startMs = new Date(toKolkataIsoString(startDatetime)).getTime();
  const endMs = new Date(toKolkataIsoString(endDatetime)).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return 'Please enter valid start and end dates.';
  }

  if (endMs <= startMs) {
    return 'End date and time must be later than start date and time.';
  }

  if (requireFutureEnd && endMs <= Date.now()) {
    return 'End date and time must be in the future to publish this poll.';
  }

  return null;
}

/**
 * Checks whether a poll's end deadline has already passed relative to nowMs.
 */
export function isPollEndCompleted(endDatetime?: string, nowMs = Date.now()): boolean {
  if (!endDatetime) return true;
  return new Date(endDatetime).getTime() <= nowMs;
}

/**
 * Checks whether a poll's start date & time has already arrived relative to nowMs.
 */
export function hasPollStarted(startDatetime?: string, nowMs = Date.now()): boolean {
  if (!startDatetime) return true;
  return new Date(startDatetime).getTime() <= nowMs;
}

/**
 * Checks whether a poll has an invalid schedule window (start >= end).
 */
export function hasInvalidPollWindow(startDatetime?: string, endDatetime?: string): boolean {
  if (!startDatetime || !endDatetime) return true;
  return new Date(endDatetime).getTime() <= new Date(startDatetime).getTime();
}
