import React, { useMemo, useState } from 'react';
import { Employee, TargetAudience } from '../../types';
import { Users, UserX, UserCheck, Search, Check, Shield } from 'lucide-react';

interface PollAudienceSelectorProps {
  targetAudience: TargetAudience;
  onTargetAudienceChange: (value: TargetAudience) => void;
  selectedEmployeeIds: number[];
  onSelectedEmployeeIdsChange: (ids: number[]) => void;
  employees: Employee[];
  loadingEmployees?: boolean;
  compact?: boolean;
}

/**
 * WhatsApp-style poll audience & privacy selector:
 * - All Employees: everyone active can view & vote
 * - Restricted Employees: everyone active EXCEPT selected employees
 * - Only Share With: ONLY the selected active employees
 */
export const PollAudienceSelector: React.FC<PollAudienceSelectorProps> = ({
  targetAudience,
  onTargetAudienceChange,
  selectedEmployeeIds,
  onSelectedEmployeeIdsChange,
  employees,
  loadingEmployees = false,
  compact = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.is_active),
    [employees]
  );

  const selectedSet = useMemo(() => new Set(selectedEmployeeIds), [selectedEmployeeIds]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeEmployees;
    return activeEmployees.filter((emp) => {
      const mobile = (emp.mobile_number || '').replace('+91', '').replace('+', '').toLowerCase();
      return (
        emp.full_name.toLowerCase().includes(q) ||
        emp.employee_id.toLowerCase().includes(q) ||
        mobile.includes(q) ||
        (emp.department_name && emp.department_name.toLowerCase().includes(q))
      );
    });
  }, [activeEmployees, searchQuery]);

  const isRestrictedMode = targetAudience === 'excluded_employees';
  const isOnlyShareMode = targetAudience === 'selected_employees';
  const needsEmployeePicker = isRestrictedMode || isOnlyShareMode;

  const eligibleRecipientCount = useMemo(() => {
    if (targetAudience === 'all') return activeEmployees.length;
    if (isOnlyShareMode) return activeEmployees.filter((e) => selectedSet.has(e.id)).length;
    if (isRestrictedMode) return activeEmployees.filter((e) => !selectedSet.has(e.id)).length;
    return activeEmployees.length;
  }, [targetAudience, activeEmployees, selectedSet, isOnlyShareMode, isRestrictedMode]);

  const handleToggleEmployee = (empId: number) => {
    if (selectedSet.has(empId)) {
      onSelectedEmployeeIdsChange(selectedEmployeeIds.filter((id) => id !== empId));
    } else {
      onSelectedEmployeeIdsChange([...selectedEmployeeIds, empId]);
    }
  };

  const handleSelectAllFiltered = () => {
    const merged = new Set(selectedEmployeeIds);
    filteredEmployees.forEach((e) => merged.add(e.id));
    onSelectedEmployeeIdsChange(Array.from(merged));
  };

  const handleClearSelection = () => {
    onSelectedEmployeeIdsChange([]);
  };

  return (
    <div className="space-y-3">
      {/* Privacy Dropdown */}
      <div className="space-y-1.5">
        <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Shield className="w-3.5 h-3.5 text-orange-400" />
          <span>Poll Audience Privacy (Who Can Receive &amp; Vote)</span>
        </label>
        <select
          value={targetAudience === 'department' ? 'all' : targetAudience}
          onChange={(e) => {
            const nextVal = e.target.value as TargetAudience;
            onTargetAudienceChange(nextVal);
            if (nextVal === 'all') {
              onSelectedEmployeeIdsChange([]);
              setSearchQuery('');
            }
          }}
          className="w-full px-3.5 py-2.5 bg-slate-950/75 border border-blue-400/20 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all cursor-pointer"
        >
          <option value="all">All Employees (Send to everyone)</option>
          <option value="excluded_employees">Restricted Employees (My Employees Except...)</option>
          <option value="selected_employees">Only Share With... (Selected Employees Only)</option>
        </select>

        {/* Contextual Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5">
          {targetAudience === 'all' ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <Users className="w-3.5 h-3.5" />
              All {activeEmployees.length} active employee(s) will receive this poll.
            </span>
          ) : isRestrictedMode ? (
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <UserX className="w-3.5 h-3.5 text-rose-400" />
              Selected employees below will be <strong>excluded</strong> from receiving or voting in this poll.
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-400">
              <UserCheck className="w-3.5 h-3.5 text-orange-400" />
              <strong>Only</strong> the employees selected below will receive and vote in this poll.
            </span>
          )}

          {needsEmployeePicker && (
            <span className="px-2 py-0.5 rounded-full bg-slate-800/90 border border-slate-700 text-slate-200 font-mono">
              Recipients: <strong className="text-white">{eligibleRecipientCount}</strong> / {activeEmployees.length}
            </span>
          )}
        </div>
      </div>

      {/* Employee Picker Box (Shown for Restricted Employees & Only Share With) */}
      {needsEmployeePicker && (
        <div
          className={`rounded-xl border p-3.5 space-y-3 ${
            isRestrictedMode
              ? 'bg-rose-500/[0.06] border-rose-500/25'
              : 'bg-amber-500/[0.06] border-amber-500/25'
          }`}
        >
          {/* Picker Header + Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              {isRestrictedMode ? (
                <>
                  <UserX className="w-4 h-4 text-rose-400" />
                  <span>Select Employees to Restrict ({selectedEmployeeIds.length} excluded)</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4 text-orange-400" />
                  <span>Select Employees to Share With ({selectedEmployeeIds.length} chosen)</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                disabled={filteredEmployees.length === 0}
                className="px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer transition-colors"
              >
                Select All ({filteredEmployees.length})
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                disabled={selectedEmployeeIds.length === 0}
                className="px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search employee by name, ID, mobile, or department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-slate-950/75 border border-blue-400/20 rounded-xl text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1.5 text-slate-400 hover:text-white text-xs px-1 cursor-pointer"
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          {/* Employee Checkbox List */}
          {loadingEmployees ? (
            <div className="py-6 text-center text-xs text-slate-400">
              Loading active employees...
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              {activeEmployees.length === 0
                ? 'No active employees found.'
                : `No active employees match "${searchQuery}".`}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto pr-1 ${
                compact ? 'max-h-40' : 'max-h-56'
              }`}
            >
              {filteredEmployees.map((emp) => {
                const isSelected = selectedSet.has(emp.id);
                const cleanMobile = (emp.mobile_number || '').replace('+91', '').replace('+', '');
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => handleToggleEmployee(emp.id)}
                    className={`flex items-center justify-between gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? isRestrictedMode
                          ? 'bg-rose-500/15 border-rose-500/50 text-white'
                          : 'bg-amber-500/15 border-orange-500/50 text-white'
                        : 'bg-slate-950/70 border-slate-800/90 text-slate-300 hover:border-slate-700 hover:bg-slate-900/70'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                          isSelected
                            ? isRestrictedMode
                              ? 'bg-rose-500 border-rose-400 text-white keep-white'
                              : 'bg-orange-500 border-orange-400 text-white keep-white'
                            : 'bg-slate-900 border-slate-700'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-xs text-white truncate">
                            {emp.full_name}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/25">
                            {emp.employee_id}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono truncate">
                          {cleanMobile || '—'}
                          {emp.department_name ? ` • ${emp.department_name}` : ''}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                        isSelected
                          ? isRestrictedMode
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-orange-500/20 text-orange-400'
                          : isRestrictedMode
                          ? 'bg-emerald-500/12 text-emerald-400'
                          : 'bg-slate-800/80 text-slate-500'
                      }`}
                    >
                      {isSelected
                        ? isRestrictedMode
                          ? 'Restricted'
                          : 'Selected'
                        : isRestrictedMode
                        ? 'Allowed'
                        : 'Hidden'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedEmployeeIds.length === 0 && (
            <p className="text-[11px] text-amber-400">
              {isRestrictedMode
                ? 'Select at least one employee to restrict, or switch privacy back to "All Employees".'
                : 'Select at least one employee who should receive this poll.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
