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
        <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3a544b] dark:text-[#9ec2b6]">
          <Shield className="w-3.5 h-3.5 text-[#197a5a] dark:text-[#9ef5d8]" />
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
          className="w-full px-3.5 py-2.5 bg-white/90 dark:bg-[#071a15]/85 border border-[#0b241e]/14 dark:border-[#b8fee6]/16 rounded-xl text-sm text-[#0b241e] dark:text-[#ecf7f2] focus:outline-none focus:border-[#28a97d] focus:ring-2 focus:ring-[#28a97d]/20 transition-all cursor-pointer"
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
            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <UserCheck className="w-3.5 h-3.5 text-sky-400" />
              <strong>Only</strong> the employees selected below will receive and vote in this poll.
            </span>
          )}

          {needsEmployeePicker && (
            <span className="px-2 py-0.5 rounded-full bg-[#e6f0ec] dark:bg-[#13332a] border border-[#0b241e]/10 dark:border-[#b8fee6]/16 text-[#0b241e] dark:text-[#dceee7] font-mono">
              Recipients: <strong>{eligibleRecipientCount}</strong> / {activeEmployees.length}
            </span>
          )}
        </div>
      </div>

      {/* Employee Picker Box (Shown for Restricted Employees & Only Share With) */}
      {needsEmployeePicker && (
        <div
          className={`rounded-2xl border p-3.5 space-y-3 ${
            isRestrictedMode
              ? 'bg-rose-50/70 border-rose-200 dark:bg-rose-950/15 dark:border-rose-500/25'
              : 'bg-[#eef5f2] border-[#28a97d]/25 dark:bg-[#0b261f]/60 dark:border-[#9ef5d8]/22'
          }`}
        >
          {/* Picker Header + Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#0b241e] dark:text-white flex items-center gap-2">
              {isRestrictedMode ? (
                <>
                  <UserX className="w-4 h-4 text-rose-500" />
                  <span>Select Employees to Restrict ({selectedEmployeeIds.length} excluded)</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4 text-[#197a5a] dark:text-[#9ef5d8]" />
                  <span>Select Employees to Share With ({selectedEmployeeIds.length} chosen)</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                disabled={filteredEmployees.length === 0}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0d2a22] border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[#0b241e] dark:text-[#dceee7] hover:bg-[#e6f0ec] dark:hover:bg-[#143a2f] disabled:opacity-40 cursor-pointer transition-colors"
              >
                Select All ({filteredEmployees.length})
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                disabled={selectedEmployeeIds.length === 0}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0d2a22] border border-[#0b241e]/12 dark:border-[#b8fee6]/16 text-[#546d64] dark:text-[#8eb0a5] hover:text-[#0b241e] dark:hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#5c756c] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search employee by name, ID, mobile, or department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-white/95 dark:bg-[#071a15]/85 border border-[#0b241e]/14 dark:border-[#b8fee6]/16 rounded-xl text-xs text-[#0b241e] dark:text-[#ecf7f2] placeholder:text-[#789088] focus:outline-none focus:border-[#28a97d] focus:ring-2 focus:ring-[#28a97d]/20 transition-all"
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
                    className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? isRestrictedMode
                          ? 'bg-rose-100/80 border-rose-400/60 text-rose-950 dark:bg-rose-500/15 dark:border-rose-500/50 dark:text-white'
                          : 'bg-[#d8f7ea] border-[#28a97d]/50 text-[#0b241e] dark:bg-[#9ef5d8]/15 dark:border-[#9ef5d8]/45 dark:text-white'
                        : 'bg-white/85 border-[#0b241e]/10 text-[#2c473e] hover:border-[#28a97d]/35 dark:bg-[#071a15]/75 dark:border-[#b8fee6]/12 dark:text-[#c7dfd7] dark:hover:bg-[#0e2a22]'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                          isSelected
                            ? isRestrictedMode
                              ? 'bg-rose-500 border-rose-400 text-white'
                              : 'bg-[#0e3229] border-[#0e3229] text-[#b8fee6] dark:bg-[#b8fee6] dark:border-[#b8fee6] dark:text-[#07201a]'
                            : 'bg-white dark:bg-[#0c241d] border-[#0b241e]/20 dark:border-[#b8fee6]/20'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-xs text-[#0b241e] dark:text-white truncate">
                            {emp.full_name}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#e6f0ec] dark:bg-[#13332a] text-[#0e5a42] dark:text-[#9ef5d8] border border-[#0b241e]/10 dark:border-[#b8fee6]/16">
                            {emp.employee_id}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#5c756c] dark:text-[#8eb0a5] font-mono truncate">
                          {cleanMobile || '—'}
                          {emp.department_name ? ` • ${emp.department_name}` : ''}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                        isSelected
                          ? isRestrictedMode
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-blue-500/20 text-blue-300'
                          : isRestrictedMode
                          ? 'bg-emerald-500/10 text-emerald-400'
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
