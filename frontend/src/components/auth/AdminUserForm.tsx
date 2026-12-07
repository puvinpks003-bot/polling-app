import React, { useState, useEffect } from 'react';
import { Button, Input } from '../ui';
import { ShieldCheck, AlertCircle, ArrowRight } from 'lucide-react';

export interface AdminUserFormValues {
  name_or_id: string;
  mobile_number: string;
  designation: string;
  email?: string;
  is_active?: boolean;
}

export interface AdminUserFormProps {
  initialValues?: Partial<AdminUserFormValues>;
  onSubmit: (values: AdminUserFormValues) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  showStatusField?: boolean;
  disableStatusField?: boolean;
  layout?: 'stacked' | 'grid';
  isLoading?: boolean;
  externalError?: string | null;
  showTrailingArrow?: boolean;
  footerSlot?: React.ReactNode;
}

function cleanMobileDigits(raw?: string): string {
  const value = (raw || '').trim();
  const stripped = value.startsWith('+91') ? value.slice(3) : value.replace(/^\+/, '');
  return stripped.replace(/\D/g, '').slice(0, 10);
}

export const AdminUserForm: React.FC<AdminUserFormProps> = ({
  initialValues,
  onSubmit,
  onCancel,
  submitLabel = 'Create Admin',
  showStatusField = false,
  disableStatusField = false,
  layout = 'stacked',
  isLoading = false,
  externalError = null,
  showTrailingArrow = false,
  footerSlot,
}) => {
  const [nameOrId, setNameOrId] = useState(initialValues?.name_or_id || '');
  const [mobileNumber, setMobileNumber] = useState(cleanMobileDigits(initialValues?.mobile_number));
  const [designation, setDesignation] = useState(initialValues?.designation || '');
  const [email, setEmail] = useState(initialValues?.email || '');
  const [isActive, setIsActive] = useState(initialValues?.is_active ?? true);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setNameOrId(initialValues?.name_or_id || '');
    setMobileNumber(cleanMobileDigits(initialValues?.mobile_number));
    setDesignation(initialValues?.designation || '');
    setEmail(initialValues?.email || '');
    setIsActive(initialValues?.is_active ?? true);
    setValidationError(null);
  }, [initialValues]);

  const handleMobileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setMobileNumber(digitsOnly);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedName = nameOrId.trim();
    const digits = mobileNumber.replace(/\D/g, '');
    const trimmedDesignation = designation.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setValidationError('Please enter Full Name or Employee ID.');
      return;
    }
    if (!digits) {
      setValidationError('Please enter a 10-digit mobile number.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setValidationError('Please enter a valid 10-digit Indian mobile number (starts with 6, 7, 8, or 9).');
      return;
    }
    if (!trimmedDesignation) {
      setValidationError('Please enter Designation.');
      return;
    }
    if (trimmedEmail) {
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(trimmedEmail)) {
        setValidationError('Please enter a valid Gmail / email address (e.g. name@gmail.com).');
        return;
      }
      if (trimmedEmail.toLowerCase().endsWith('@gmail.com')) {
        const username = trimmedEmail.slice(0, -10);
        if (!/^[a-zA-Z0-9.]+$/.test(username) || username.includes('..') || username.length < 3) {
          setValidationError('Please enter a valid Gmail address.');
          return;
        }
      }
    }

    await onSubmit({
      name_or_id: trimmedName,
      mobile_number: `+91${digits}`,
      designation: trimmedDesignation,
      email: trimmedEmail || undefined,
      ...(showStatusField ? { is_active: isActive } : {}),
    });
  };

  const displayError = validationError || externalError;
  const isGrid = layout === 'grid';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {displayError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{displayError}</span>
        </div>
      )}

      <div className={isGrid ? 'p-4 rounded-xl bg-[#060d24]/70 border border-blue-400/15 space-y-4' : 'space-y-4'}>
        {isGrid && (
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-purple-300 pb-2 border-b border-blue-400/15">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Administrator Identity &amp; Portal Access</span>
          </div>
        )}

        <div className={isGrid ? 'grid grid-cols-1 sm:grid-cols-2 gap-4 items-start' : 'space-y-4'}>
          <Input
            label="Full Name or Employee ID *"
            placeholder="e.g. Selvakumar or SGCS001"
            value={nameOrId}
            onChange={(e) => setNameOrId(e.target.value)}
            helperText="Enter identification name or official employee code."
            required
          />

          <div className="w-full space-y-1.5">
            <label
              htmlFor="admin-mobile-input"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 whitespace-nowrap"
            >
              Mobile Number *
            </label>
            <div className="flex items-center w-full bg-slate-950/75 border border-blue-400/20 rounded-xl focus-within:border-blue-400/60 focus-within:ring-2 focus-within:ring-blue-500/25 transition-all overflow-hidden">
              <span className="px-3 py-2.5 bg-[#08112b] border-r border-blue-400/20 text-xs font-mono font-semibold text-slate-300 select-none shrink-0">
                +91
              </span>
              <input
                id="admin-mobile-input"
                type="tel"
                inputMode="numeric"
                placeholder="e.g. 9876543210"
                value={mobileNumber}
                onChange={handleMobileChange}
                maxLength={10}
                required
                className="w-full px-3.5 py-2.5 bg-transparent text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>
            <p className="text-xs text-slate-400">10-digit mobile number for system identification.</p>
          </div>
        </div>

        <div className={isGrid ? 'grid grid-cols-1 sm:grid-cols-2 gap-4 items-start' : 'space-y-4'}>
          <Input
            label="Designation *"
            placeholder="e.g. System Administrator, HR Director"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            helperText="Official corporate title or operational role."
            required
          />

          <Input
            label="Gmail / Email Address (Optional)"
            type="email"
            placeholder="e.g. admin@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            helperText="Optional Gmail address for communication and audit logging."
          />
        </div>

        {showStatusField && (
          <div className="w-full space-y-1.5">
            <label
              htmlFor="admin-account-status"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300 whitespace-nowrap"
            >
              Account Status
            </label>
            <select
              id="admin-account-status"
              value={isActive ? 'true' : 'false'}
              disabled={disableStatusField}
              onChange={(e) => setIsActive(e.target.value === 'true')}
              className="w-full h-[42px] px-3.5 py-2.5 bg-slate-950/75 border border-blue-400/20 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="true">Active (Full Admin Access)</option>
              <option value="false">Inactive (Suspended)</option>
            </select>
            {disableStatusField && (
              <p className="text-xs text-slate-400">You cannot deactivate your currently signed-in account.</p>
            )}
          </div>
        )}
      </div>

      {onCancel ? (
        <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-slate-800/80">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={isLoading}
            className="gap-2 px-5 bg-gradient-to-r from-indigo-600 via-purple-600 to-blue-600 hover:from-indigo-500 hover:via-purple-500 hover:to-blue-500"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{submitLabel}</span>
          </Button>
        </div>
      ) : (
        <Button
          type="submit"
          className="w-full mt-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold py-2.5 shadow-lg shadow-blue-500/20"
          size="lg"
          isLoading={isLoading}
        >
          <ShieldCheck className="w-4 h-4 mr-1.5" />
          <span>{submitLabel}</span>
          {showTrailingArrow && <ArrowRight className="w-4 h-4 ml-1.5" />}
        </Button>
      )}

      {footerSlot}
    </form>
  );
};
