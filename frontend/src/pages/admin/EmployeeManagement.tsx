import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { employeeApi, departmentApi, adminApi } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { formatIndiaDate, getKolkataDateInputString } from '../../lib/date';
import { Employee, Department, AdminUser } from '../../types';
import { Button, Input, Card, Badge, Modal, Skeleton, ConfirmModal, Pagination, PollLoadingScreen } from '../../components/ui';
import { AdminUserForm, AdminUserFormValues } from '../../components/auth/AdminUserForm';
import {
  Users, UserPlus, Upload, Download,
  Search, Filter, Edit, Trash2,
  Phone, Mail, Calendar, AlertCircle, ArrowLeft,
  ShieldCheck, Briefcase, CheckCircle2
} from 'lucide-react';

type DirectoryTab = 'employees' | 'admins';

function extractApiError(err: any, fallback: string): string {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (typeof data === 'string') return data;
  if (data.error) return String(data.error);
  if (data.detail) return String(data.detail);
  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const val = data[firstKey];
    if (Array.isArray(val) && val.length > 0) return String(val[0]);
    if (typeof val === 'string') return val;
  }
  return fallback;
}

export type EmployeeStatusFilter = '' | 'true' | 'false';

export interface EmployeeManagementProps {
  initialStatusFilter?: EmployeeStatusFilter;
}

function resolveEmployeeStatus(
  propFilter: EmployeeStatusFilter | undefined,
  pathname: string,
  searchParams: URLSearchParams
): EmployeeStatusFilter {
  if (propFilter !== undefined) return propFilter;
  if (pathname.endsWith('/active')) return 'true';
  if (pathname.endsWith('/inactive')) return 'false';

  const statusParam = (searchParams.get('status') || searchParams.get('is_active') || '').toLowerCase();
  if (statusParam === 'active' || statusParam === 'true') return 'true';
  if (statusParam === 'inactive' || statusParam === 'false') return 'false';
  return '';
}

export const EmployeeManagement: React.FC<EmployeeManagementProps> = ({ initialStatusFilter }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user: currentUser } = useAuth();
  const currentAdminId = (currentUser as AdminUser | null)?.id;
  const resolvedRouteStatus = resolveEmployeeStatus(initialStatusFilter, location.pathname, searchParams);
  const initialTabParam: DirectoryTab =
    resolvedRouteStatus === '' && searchParams.get('tab') === 'admins' ? 'admins' : 'employees';

  const [activeTab, setActiveTab] = useState<DirectoryTab>(initialTabParam);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<EmployeeStatusFilter>(resolvedRouteStatus);
  const [employeePage, setEmployeePage] = useState(1);
  const [adminPage, setAdminPage] = useState(1);
  const EMPLOYEE_PAGE_SIZE = 10;
  const latestRequestRef = useRef(0);

  useEffect(() => {
    setSelectedStatus(resolvedRouteStatus);
    if (resolvedRouteStatus !== '') {
      setActiveTab('employees');
    } else if (searchParams.get('tab') === 'admins') {
      setActiveTab('admins');
    }
  }, [resolvedRouteStatus, searchParams]);

  useEffect(() => {
    if (activeTab === 'admins') {
      document.title = 'Admin Management | SG ONE Admin';
    } else if (selectedStatus === 'true') {
      document.title = 'Active Employees | SG ONE Admin';
    } else if (selectedStatus === 'false') {
      document.title = 'Inactive Employees | SG ONE Admin';
    } else {
      document.title = 'Employee Management | SG ONE Admin';
    }
  }, [selectedStatus, activeTab]);

  useEffect(() => {
    setEmployeePage(1);
    setAdminPage(1);
  }, [search, selectedDept, selectedStatus, activeTab]);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // Admin Modals state
  const [isAddAdminModalOpen, setIsAddAdminModalOpen] = useState(false);
  const [isEditAdminModalOpen, setIsEditAdminModalOpen] = useState(false);
  const [isViewAdminModalOpen, setIsViewAdminModalOpen] = useState(false);
  const [isDeleteAdminModalOpen, setIsDeleteAdminModalOpen] = useState(false);
  const [selectedAdmin, setSelectedAdmin] = useState<AdminUser | null>(null);
  const [adminInitialValues, setAdminInitialValues] = useState<Partial<AdminUserFormValues> | undefined>(undefined);
  const [adminFormError, setAdminFormError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{ message: string; created_count: number; errors: string[] } | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Form Fields
  const [formData, setFormData] = useState({
    employee_id: '',
    full_name: '',
    mobile_number: '',
    email: '',
    department: '',
    designation: '',
    joining_date: getKolkataDateInputString(),
    is_active: true,
  });

  const loadData = async (statusOverride: EmployeeStatusFilter = selectedStatus) => {
    const reqId = ++latestRequestRef.current;
    setLoading(true);
    try {
      const [empRes, adminRes, deptRes] = await Promise.allSettled([
        employeeApi.list({
          search: search || undefined,
          department: selectedDept || undefined,
          is_active: statusOverride !== '' ? statusOverride : undefined,
        }),
        adminApi.list({
          search: search || undefined,
          is_active: statusOverride !== '' ? statusOverride : undefined,
        }),
        departmentApi.list(),
      ]);
      if (reqId !== latestRequestRef.current) return;
      if (empRes.status === 'fulfilled') {
        setEmployees(empRes.value);
      }
      if (adminRes.status === 'fulfilled') {
        setAdmins(adminRes.value);
      }
      if (deptRes.status === 'fulfilled') {
        setDepartments(deptRes.value);
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (reqId === latestRequestRef.current) {
        setLoading(false);
        setInitialLoading(false);
      }
    }
  };

  useEffect(() => {
    loadData(resolvedRouteStatus);
  }, [selectedDept, resolvedRouteStatus]);

  const handleStatusFilterChange = (nextStatus: EmployeeStatusFilter) => {
    setSelectedStatus(nextStatus);
    if (activeTab === 'admins') {
      loadData(nextStatus);
      return;
    }
    if (nextStatus === 'true') {
      navigate('/admin/employees/active');
    } else if (nextStatus === 'false') {
      navigate('/admin/employees/inactive');
    } else {
      navigate('/admin/employees');
    }
  };

  const handleTabSwitch = (tab: DirectoryTab) => {
    setActiveTab(tab);
    setBannerMsg(null);
    if (tab === 'admins') {
      if (location.pathname !== '/admin/employees') {
        setSelectedStatus('');
        navigate('/admin/employees?tab=admins');
      } else {
        navigate('/admin/employees?tab=admins', { replace: true });
      }
    } else {
      navigate('/admin/employees', { replace: true });
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadData(selectedStatus);
  };

  const handleOpenAdd = () => {
    setFormData({
      employee_id: `EMP${Math.floor(100 + Math.random() * 900)}`,
      full_name: '',
      mobile_number: '',
      email: '',
      department: '',
      designation: '',
      joining_date: getKolkataDateInputString(),
      is_active: true,
    });
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (emp: Employee) => {
    setSelectedEmployee(emp);
    const rawMob = (emp.mobile_number || '').trim();
    const cleanMobile = rawMob.startsWith('+91') ? rawMob.slice(3) : rawMob.replace(/^\+/, '');
    setFormData({
      employee_id: emp.employee_id,
      full_name: emp.full_name,
      mobile_number: cleanMobile,
      email: emp.email || '',
      department: emp.department ? String(emp.department) : '',
      designation: emp.designation || '',
      joining_date: emp.joining_date || getKolkataDateInputString(),
      is_active: emp.is_active,
    });
    setFormError(null);
    setIsEditModalOpen(true);
  };

  const handleCreateDepartment = async (newDeptName: string) => {
    try {
      const created = await departmentApi.create({ name: newDeptName });
      setDepartments((prev) => {
        if (prev.some((d) => d.id === created.id)) return prev;
        return [...prev, created];
      });
      setFormData((prev) => ({ ...prev, department: String(created.id) }));
      return created;
    } catch (err: any) {
      console.error('Failed to create department:', err);
      throw err;
    }
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // 1. Mandatory Validations
    if (!formData.employee_id.trim()) {
      setFormError('Employee ID is required.');
      return;
    }
    if (!formData.full_name.trim()) {
      setFormError('Full Name is required.');
      return;
    }

    // 2. Mobile Number Validation (Strict 10 digits starting with 6, 7, 8, or 9)
    const mobileDigits = formData.mobile_number.replace(/\D/g, '');
    if (!mobileDigits) {
      setFormError('Mobile Number is required.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(mobileDigits)) {
      setFormError('Please enter a valid 10-digit mobile number (starts with 6, 7, 8, or 9).');
      return;
    }

    // 3. Gmail / Email Validation (Optional, but if filled must be valid)
    const trimmedEmail = formData.email.trim();
    if (trimmedEmail) {
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(trimmedEmail)) {
        setFormError('Please enter a valid Gmail / Email address (e.g. name@gmail.com).');
        return;
      }
      if (trimmedEmail.toLowerCase().endsWith('@gmail.com')) {
        const username = trimmedEmail.slice(0, -10);
        if (!/^[a-zA-Z0-9.]+$/.test(username) || username.includes('..') || username.length < 3) {
          setFormError('Please enter a valid Gmail address format.');
          return;
        }
      }
    }

    setActionLoading(true);

    try {
      const payload: any = {
        ...formData,
        employee_id: formData.employee_id.trim().toUpperCase(),
        full_name: formData.full_name.trim(),
        mobile_number: `+91${mobileDigits}`,
        designation: formData.designation ? formData.designation.trim() : '',
        email: trimmedEmail || null,
        joining_date: formData.joining_date || null,
        department: formData.department ? Number(formData.department) : null,
      };

      if (isEditModalOpen && selectedEmployee) {
        await employeeApi.update(selectedEmployee.id, payload);
        setIsEditModalOpen(false);
      } else {
        await employeeApi.create(payload);
        setIsAddModalOpen(false);
      }
      loadData();
    } catch (err: any) {
      const msg = err.response?.data?.employee_id?.[0] ||
        err.response?.data?.mobile_number?.[0] ||
        err.response?.data?.email?.[0] ||
        err.response?.data?.joining_date?.[0] ||
        err.response?.data?.department?.[0] ||
        err.response?.data?.designation?.[0] ||
        err.response?.data?.error ||
        'Failed to save employee. Please check inputs.';
      setFormError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async (emp: Employee) => {
    try {
      await employeeApi.toggleStatus(emp.id, !emp.is_active);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenAddAdmin = () => {
    setSelectedAdmin(null);
    setAdminInitialValues({
      name_or_id: '',
      mobile_number: '',
      designation: '',
      email: '',
      is_active: true,
    });
    setAdminFormError(null);
    setIsAddAdminModalOpen(true);
  };

  const handleOpenEditAdmin = (adm: AdminUser) => {
    setSelectedAdmin(adm);
    const displayEmail =
      adm.email && !adm.email.endsWith('@companypulse.admin') ? adm.email : '';
    setAdminInitialValues({
      name_or_id: adm.name_or_id || adm.full_name || adm.username,
      mobile_number: adm.mobile_number || '',
      designation: adm.designation || '',
      email: displayEmail,
      is_active: adm.is_active ?? true,
    });
    setAdminFormError(null);
    setIsEditAdminModalOpen(true);
  };

  const handleSaveAdmin = async (values: AdminUserFormValues) => {
    setAdminFormError(null);
    setActionLoading(true);
    try {
      if (isEditAdminModalOpen && selectedAdmin) {
        const updated = await adminApi.update(selectedAdmin.id, {
          name_or_id: values.name_or_id,
          mobile_number: values.mobile_number,
          designation: values.designation,
          email: values.email || null,
          is_active: values.is_active ?? true,
        });
        setIsEditAdminModalOpen(false);
        setBannerMsg({
          type: 'success',
          text: `Administrator "${updated.full_name}" updated successfully.`,
        });
      } else {
        const created = await adminApi.create({
          name_or_id: values.name_or_id,
          mobile_number: values.mobile_number,
          designation: values.designation,
          email: values.email || null,
          is_active: true,
        });
        setIsAddAdminModalOpen(false);
        setActiveTab('admins');
        setBannerMsg({
          type: 'success',
          text: `Administrator "${created.full_name}" added successfully! They can now sign in via the portal.`,
        });
      }
      await loadData(selectedStatus);
    } catch (err: any) {
      setAdminFormError(extractApiError(err, 'Failed to save administrator. Please check inputs.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleAdminStatus = async (adm: AdminUser) => {
    if (adm.id === currentAdminId) {
      setBannerMsg({
        type: 'error',
        text: 'You cannot deactivate your own administrator account.',
      });
      return;
    }
    try {
      await adminApi.toggleStatus(adm.id, !(adm.is_active ?? true));
      await loadData(selectedStatus);
    } catch (err: any) {
      setBannerMsg({
        type: 'error',
        text: extractApiError(err, 'Failed to update administrator status.'),
      });
    }
  };

  const handleDeleteAdmin = async () => {
    if (!selectedAdmin) return;
    setActionLoading(true);
    try {
      await adminApi.delete(selectedAdmin.id);
      setIsDeleteAdminModalOpen(false);
      setBannerMsg({
        type: 'success',
        text: `Administrator "${selectedAdmin.full_name}" has been removed.`,
      });
      setSelectedAdmin(null);
      await loadData(selectedStatus);
    } catch (err: any) {
      setBannerMsg({
        type: 'error',
        text: extractApiError(err, 'Failed to delete administrator.'),
      });
      setIsDeleteAdminModalOpen(false);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedEmployee) return;
    setActionLoading(true);
    try {
      await employeeApi.delete(selectedEmployee.id);
      setIsDeleteModalOpen(false);
      setSelectedEmployee(null);
      loadData();
    } catch (err: any) {
      setFormError(err.response?.data?.error || 'Failed to delete employee.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setActionLoading(true);
    setImportResult(null);
    try {
      const res = await employeeApi.bulkImport(importFile);
      setImportResult(res);
      loadData();
    } catch (err: any) {
      setImportResult({
        message: 'Import failed',
        created_count: 0,
        errors: [err.response?.data?.error || 'Could not parse spreadsheet.'],
      });
    } finally {
      setActionLoading(false);
    }
  };

  const displayedEmployees =
    selectedStatus === 'true'
      ? employees.filter((e) => e.is_active)
      : selectedStatus === 'false'
      ? employees.filter((e) => !e.is_active)
      : employees;

  const displayedAdmins =
    selectedStatus === 'true'
      ? admins.filter((a) => a.is_active ?? true)
      : selectedStatus === 'false'
      ? admins.filter((a) => !(a.is_active ?? true))
      : admins;

  const pageSubtitle =
    activeTab === 'admins'
      ? 'Register, manage, and verify administrator accounts with full control center access'
      : selectedStatus === 'true'
      ? 'Currently active company employees authorized to log in and vote'
      : selectedStatus === 'false'
      ? 'Inactive or suspended employee accounts excluded from live voting'
      : 'Register, manage, and verify company employee voting credentials';

  if (initialLoading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-6">
      {selectedStatus !== '' && (
        <div className="flex items-center gap-2.5 py-1 flex-wrap">
          <button
            onClick={() => navigate('/admin')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-500/10 border border-white/[0.08] text-xs font-semibold text-zinc-300 hover:text-white hover:border-orange-500/40 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-orange-400" />
            <span>Back to Overview</span>
          </button>
          <button
            onClick={() => handleStatusFilterChange('')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500/14 border border-amber-500/25 text-xs font-semibold text-amber-400 hover:bg-amber-500/22 transition-all cursor-pointer"
          >
            <span>View All Employees</span>
          </button>
        </div>
      )}

      {/* Header & Main Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {activeTab === 'admins' ? (
                <>
                  Admin{' '}
                  <span className="bg-gradient-to-r from-[#c2410c] via-[#b45309] to-[#9a3412] dark:from-teal-300 dark:via-teal-400 dark:to-cyan-300 bg-clip-text text-transparent">
                    Management
                  </span>
                </>
              ) : selectedStatus === 'true' ? (
                <>
                  Active{' '}
                  <span className="bg-gradient-to-r from-[#047857] to-[#065f46] dark:from-emerald-300 dark:to-teal-400 bg-clip-text text-transparent">
                    Employees
                  </span>
                </>
              ) : selectedStatus === 'false' ? (
                <>
                  Inactive{' '}
                  <span className="bg-gradient-to-r from-[#be123c] to-[#9f1239] dark:from-rose-400 dark:to-rose-500 bg-clip-text text-transparent">
                    Employees
                  </span>
                </>
              ) : (
                <>
                  Employee{' '}
                  <span className="bg-gradient-to-r from-[#c2410c] via-[#b45309] to-[#9a3412] dark:from-teal-300 dark:via-teal-400 dark:to-cyan-300 bg-clip-text text-transparent">
                    Management
                  </span>
                </>
              )}
            </h1>
            {selectedStatus !== '' && activeTab === 'employees' && (
              <Badge variant={selectedStatus === 'true' ? 'emerald' : 'rose'}>
                {selectedStatus === 'true' ? 'Active Only' : 'Inactive Only'} ({displayedEmployees.length})
              </Badge>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{pageSubtitle}</p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button onClick={handleOpenAdd} className="gap-2 rounded-full px-4">
            <UserPlus className="w-4 h-4" />
            <span>Add Employee</span>
          </Button>
          <Button
            onClick={handleOpenAddAdmin}
            variant="secondary"
            className="gap-2 rounded-full px-4 border-amber-500/30 hover:border-amber-500/55"
          >
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span>Add Admin</span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => { setImportResult(null); setImportFile(null); setIsImportModalOpen(true); }}
            className="gap-2 rounded-full px-4"
          >
            <Upload className="w-4 h-4 text-orange-400" />
            <span>Bulk Excel Import</span>
          </Button>
          <a
            href={employeeApi.getExportUrl()}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border border-blue-400/25 bg-slate-900/80 hover:bg-slate-800/90 hover:border-emerald-400/45 text-slate-100 gap-2 transition-all"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Export Excel</span>
          </a>
        </div>
      </div>

      {/* Feedback Banner */}
      {bannerMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {bannerMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span>{bannerMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-slate-400 hover:text-white px-1.5 py-0.5 rounded cursor-pointer"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Directory Tabs: Employees vs Administrators */}
      <div className="v32-card inline-flex items-center gap-1.5 p-1 rounded-full border">
        <button
          type="button"
          onClick={() => handleTabSwitch('employees')}
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'employees'
              ? 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white shadow-[0_4px_14px_rgba(234,88,12,0.38)] keep-white'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-500/10'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Employees</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none ${
              activeTab === 'employees'
                ? 'bg-black/22 text-white keep-white'
                : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {displayedEmployees.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleTabSwitch('admins')}
          className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'admins'
              ? 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white shadow-[0_4px_14px_rgba(234,88,12,0.38)] keep-white'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-500/10'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Administrators</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none ${
              activeTab === 'admins'
                ? 'bg-black/22 text-white keep-white'
                : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {displayedAdmins.length}
          </span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 bg-[#0a132e]/90 border-blue-400/20">
        <form onSubmit={handleSearch} className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={
                activeTab === 'admins'
                  ? 'Search admins by name, username, designation, phone or email...'
                  : 'Search by name, employee ID, phone or email...'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-10 pr-4 bg-slate-950/75 border border-blue-400/20 rounded-xl text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all"
            />
          </div>
          <select
            value={selectedStatus}
            onChange={(e) => handleStatusFilterChange(e.target.value as EmployeeStatusFilter)}
            className="w-full md:w-44 h-10 px-3 bg-slate-950/75 border border-blue-400/20 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
          <Button type="submit" variant="secondary" size="md" className="gap-2 shrink-0">
            <Filter className="w-3.5 h-3.5 text-sky-400" />
            <span>Filter</span>
          </Button>
        </form>
      </Card>

      {/* Directory Table (Employees or Administrators) */}
      {activeTab === 'admins' ? (
        <Card className="p-0 overflow-hidden bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
          {loading ? (
            <div className="p-6 space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : displayedAdmins.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <ShieldCheck className="w-12 h-12 mx-auto text-slate-600 mb-3" />
              <p className="text-base font-semibold text-slate-300">No administrators found</p>
              <p className="text-xs text-slate-500 mt-1">
                Click &quot;Add Admin&quot; to provision a new system administrator.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card Stack (< md) */}
              <div className="md:hidden p-3 space-y-2.5">
                {displayedAdmins
                  .slice((adminPage - 1) * EMPLOYEE_PAGE_SIZE, adminPage * EMPLOYEE_PAGE_SIZE)
                  .map((adm) => {
                    const isSelf = adm.id === currentAdminId;
                    const isActive = adm.is_active ?? true;
                    const displayEmail =
                      adm.email && !adm.email.endsWith('@companypulse.admin') ? adm.email : null;
                    return (
                      <div
                        key={adm.id}
                        className="rounded-xl border border-white/[0.08] bg-zinc-500/[0.04] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0 keep-white">
                              {(adm.full_name || adm.username || 'A').trim().charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-sm text-white truncate">
                                  {adm.full_name || adm.username}
                                </span>
                                {isSelf && (
                                  <Badge variant="amber" className="text-[10px] py-0 px-1.5">
                                    You
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400">
                                <span className="font-mono text-amber-400">{adm.username}</span>
                                <span>·</span>
                                <span className="truncate">{adm.designation || 'Management'}</span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleAdminStatus(adm)}
                            disabled={isSelf}
                            className="cursor-pointer disabled:cursor-not-allowed shrink-0"
                          >
                            <Badge variant={isActive ? 'emerald' : 'rose'}>
                              {isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono">
                            {adm.mobile_number ? adm.mobile_number.replace(/^\+91/, '').replace(/^\+/, '') : '—'}
                          </span>
                          {displayEmail && <span className="truncate text-[11px]">{displayEmail}</span>}
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/[0.06]">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => { setSelectedAdmin(adm); setIsViewAdminModalOpen(true); }}
                            className="h-8 text-xs"
                          >
                            View
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEditAdmin(adm)}
                            className="h-8 text-xs text-orange-400 border-orange-500/30"
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isSelf}
                            onClick={() => { setSelectedAdmin(adm); setIsDeleteAdminModalOpen(true); }}
                            className="h-8 text-xs text-rose-400 border-rose-500/30 disabled:opacity-35"
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Desktop Table (md:+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-300">
                  <thead className="text-xs uppercase bg-[#08112b]/95 text-slate-400 border-b border-blue-400/15">
                    <tr>
                      <th className="px-5 py-3.5">Admin ID / Username</th>
                      <th className="px-5 py-3.5">Full Name</th>
                      <th className="px-5 py-3.5">Designation</th>
                      <th className="px-5 py-3.5">Mobile Number</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-400/10">
                    {displayedAdmins
                      .slice((adminPage - 1) * EMPLOYEE_PAGE_SIZE, adminPage * EMPLOYEE_PAGE_SIZE)
                      .map((adm) => {
                        const isSelf = adm.id === currentAdminId;
                        const isActive = adm.is_active ?? true;
                        const displayEmail =
                          adm.email && !adm.email.endsWith('@companypulse.admin') ? adm.email : null;
                        return (
                          <tr key={adm.id} className="hover:bg-blue-500/[0.06] transition-colors group">
                            <td className="px-5 py-3.5 font-mono text-xs font-semibold">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-amber-500/12 border border-amber-500/25 text-amber-400">
                                {adm.username}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 font-medium text-white">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-xs font-bold text-white shadow-sm ring-1 ring-white/15 shrink-0 keep-white">
                                  {(adm.full_name || adm.username || 'A').trim().charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-white group-hover:text-orange-400 transition-colors">
                                      {adm.full_name || adm.username}
                                    </span>
                                    {isSelf && (
                                      <Badge variant="amber" className="text-[10px] py-0 px-1.5">
                                        You
                                      </Badge>
                                    )}
                                  </div>
                                  {displayEmail && <span className="block text-xs text-slate-400">{displayEmail}</span>}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 text-xs text-slate-300">
                              {adm.designation || 'Management'}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-xs text-slate-300">
                              {adm.mobile_number ? adm.mobile_number.replace(/^\+91/, '').replace(/^\+/, '') : '—'}
                            </td>
                            <td className="px-5 py-3.5">
                              <button
                                type="button"
                                onClick={() => handleToggleAdminStatus(adm)}
                                disabled={isSelf}
                                className="cursor-pointer transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-75"
                                title={isSelf ? 'Cannot deactivate your own account' : 'Click to toggle status'}
                              >
                                <Badge variant={isActive ? 'emerald' : 'rose'}>
                                  {isActive ? 'Active' : 'Inactive'}
                                </Badge>
                              </button>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => { setSelectedAdmin(adm); setIsViewAdminModalOpen(true); }}
                                >
                                  View
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleOpenEditAdmin(adm)}
                                  className="text-orange-400 hover:text-orange-300"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={isSelf}
                                  onClick={() => { setSelectedAdmin(adm); setIsDeleteAdminModalOpen(true); }}
                                  title={isSelf ? 'Cannot delete your own account' : 'Delete admin'}
                                  className="text-rose-400 hover:text-rose-300 disabled:opacity-35"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              <div className="px-5 pb-3">
                <Pagination
                  currentPage={adminPage}
                  totalItems={displayedAdmins.length}
                  pageSize={EMPLOYEE_PAGE_SIZE}
                  onPageChange={setAdminPage}
                  itemLabel="administrators"
                />
              </div>
            </>
          )}
        </Card>
      ) : (
      <Card className="p-0 overflow-hidden bg-gradient-to-br from-[#0c1636]/95 via-[#0a122c]/95 to-[#15113a]/95 border-blue-400/20">
        {loading ? (
          <div className="p-6 space-y-3">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : displayedEmployees.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Users className="w-12 h-12 mx-auto text-slate-600 mb-3" />
            <p className="text-base font-semibold text-slate-300">
              {selectedStatus === 'true'
                ? 'No active employees found'
                : selectedStatus === 'false'
                ? 'No inactive employees found'
                : 'No employees found'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {selectedStatus === ''
                ? 'Add your first employee to get started with polling.'
                : 'No employee records match this status filter.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card Stack (< md) */}
            <div className="md:hidden p-3 space-y-2.5">
              {displayedEmployees
                .slice((employeePage - 1) * EMPLOYEE_PAGE_SIZE, employeePage * EMPLOYEE_PAGE_SIZE)
                .map((emp) => (
                  <div
                    key={emp.id}
                    className="rounded-xl border border-white/[0.08] bg-zinc-500/[0.04] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0 keep-white">
                          {(emp.full_name || 'E').trim().charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-white truncate">{emp.full_name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400">
                            <span className="font-mono text-amber-400 font-semibold">{emp.employee_id}</span>
                            <span>·</span>
                            <span className="font-mono">
                              {(emp.mobile_number || '').replace(/^\+91/, '').replace(/^\+/, '')}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleToggleStatus(emp)}
                        className="cursor-pointer shrink-0 active:scale-95 transition-transform"
                        title="Click to toggle status"
                      >
                        <Badge variant={emp.is_active ? 'emerald' : 'rose'}>
                          {emp.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </button>
                    </div>
                    {emp.email && (
                      <p className="text-[11px] text-slate-400 truncate">{emp.email}</p>
                    )}
                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/[0.06]">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setSelectedEmployee(emp); setIsViewModalOpen(true); }}
                        className="h-8 text-xs"
                      >
                        View
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenEdit(emp)}
                        className="h-8 text-xs text-orange-400 border-orange-500/30"
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setSelectedEmployee(emp); setIsDeleteModalOpen(true); }}
                        className="h-8 text-xs text-rose-400 border-rose-500/30"
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
            </div>

            {/* Desktop Table (md:+) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="text-xs uppercase bg-[#08112b]/95 text-slate-400 border-b border-blue-400/15">
                <tr>
                  <th className="px-5 py-3.5">Employee ID</th>
                  <th className="px-5 py-3.5">Full Name</th>
                  <th className="px-5 py-3.5">Mobile Number</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-400/10">
                {displayedEmployees
                  .slice((employeePage - 1) * EMPLOYEE_PAGE_SIZE, employeePage * EMPLOYEE_PAGE_SIZE)
                  .map((emp) => (
                  <tr key={emp.id} className="hover:bg-blue-500/[0.06] transition-colors group">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-amber-500/12 border border-amber-500/25 text-amber-400">
                        {emp.employee_id}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-white">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#fb923c] to-[#ea580c] flex items-center justify-center text-xs font-bold text-white shadow-sm ring-1 ring-white/15 shrink-0 keep-white">
                          {(emp.full_name || 'E').trim().charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <span className="font-semibold text-white group-hover:text-orange-400 transition-colors">
                            {emp.full_name}
                          </span>
                          {emp.email && <span className="block text-xs text-slate-400">{emp.email}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-300">
                      {(emp.mobile_number || '').replace(/^\+91/, '').replace(/^\+/, '')}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => handleToggleStatus(emp)}
                        className="cursor-pointer transition-transform active:scale-95"
                        title="Click to toggle status"
                      >
                        <Badge variant={emp.is_active ? 'emerald' : 'rose'}>
                          {emp.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => { setSelectedEmployee(emp); setIsViewModalOpen(true); }}
                        >
                          View
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenEdit(emp)}
                          className="text-orange-400 hover:text-orange-300"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => { setSelectedEmployee(emp); setIsDeleteModalOpen(true); }}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 pb-3">
            <Pagination
              currentPage={employeePage}
              totalItems={displayedEmployees.length}
              pageSize={EMPLOYEE_PAGE_SIZE}
              onPageChange={setEmployeePage}
              itemLabel="employees"
            />
          </div>
        </>
      )}
      </Card>
      )}

      {/* Add / Edit Employee Modal */}
      <Modal
        isOpen={isAddModalOpen || isEditModalOpen}
        onClose={() => { setIsAddModalOpen(false); setIsEditModalOpen(false); }}
        title={isEditModalOpen ? `Edit Employee (${formData.employee_id})` : 'Register New Employee'}
        description="Employees can access polls only after registration with an authorized mobile number"
        maxWidth="xl"
      >
        <form onSubmit={handleSaveEmployee} className="space-y-5">
          {formError && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Identity & Contact */}
          <div className="p-4 rounded-xl bg-[#060d24]/70 border border-blue-400/15 space-y-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-400 pb-2 border-b border-blue-400/15">
              <Users className="w-3.5 h-3.5" />
              <span>Identity &amp; Contact Information</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <Input
                label="Employee ID *"
                placeholder="e.g. SGSC025"
                value={formData.employee_id}
                onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                className="font-mono uppercase disabled:opacity-60 disabled:cursor-not-allowed"
                required
                disabled={isEditModalOpen}
              />
              <Input
                label="Full Name *"
                placeholder="e.g. Rahul Sharma"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="w-full space-y-1.5">
                <label
                  htmlFor="employee-mobile-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 whitespace-nowrap"
                >
                  Mobile Number *
                </label>
                <div className="flex items-center w-full bg-slate-950/75 border border-blue-400/20 rounded-xl focus-within:border-blue-400/60 focus-within:ring-2 focus-within:ring-blue-500/25 transition-all overflow-hidden">
                  <span className="px-3 py-2.5 bg-[#08112b] border-r border-blue-400/20 text-xs font-mono font-semibold text-slate-300 select-none shrink-0">
                    +91
                  </span>
                  <input
                    id="employee-mobile-input"
                    type="tel"
                    inputMode="numeric"
                    placeholder="9876543210"
                    value={formData.mobile_number}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setFormData({ ...formData, mobile_number: digits });
                    }}
                    maxLength={10}
                    required
                    className="w-full px-3.5 py-2.5 bg-transparent text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none"
                  />
                </div>
                <p className="text-xs text-slate-400">10 digits starting with 6, 7, 8, or 9</p>
              </div>

              <Input
                label="Email Address (Optional)"
                type="email"
                placeholder="e.g. rahul@gmail.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                helperText="Valid email or Gmail address"
              />
            </div>
          </div>

          {/* Section 2: Onboarding & Account Access */}
          <div className="p-4 rounded-xl bg-[#060d24]/70 border border-blue-400/15 space-y-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-400 pb-2 border-b border-blue-400/15">
              <Calendar className="w-3.5 h-3.5" />
              <span>Onboarding &amp; Account Access</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <Input
                label="Joining Date (Optional)"
                type="date"
                value={formData.joining_date}
                onChange={(e) => setFormData({ ...formData, joining_date: e.target.value })}
                className="[color-scheme:dark]"
              />
              <div className="w-full space-y-1.5">
                <label
                  htmlFor="employee-account-status"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 whitespace-nowrap"
                >
                  Account Status
                </label>
                <select
                  id="employee-account-status"
                  value={formData.is_active ? 'true' : 'false'}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.value === 'true' })}
                  className="w-full h-[42px] px-3.5 py-2.5 bg-slate-950/75 border border-blue-400/20 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-blue-400/60 focus:ring-2 focus:ring-blue-500/25 transition-all"
                >
                  <option value="true">Active (Can Login &amp; Vote)</option>
                  <option value="false">Inactive (Suspended)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-slate-800/80">
            <Button
              type="button"
              variant="outline"
              onClick={() => { setIsAddModalOpen(false); setIsEditModalOpen(false); }}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={actionLoading} className="gap-2 px-5">
              <UserPlus className="w-4 h-4" />
              <span>{isEditModalOpen ? 'Save Changes' : 'Register Employee'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Employee Modal */}
      <Modal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        title="Employee Profile Details"
        description="Registered voter record in SG ONE"
        maxWidth="lg"
      >
        {selectedEmployee && (
          <div className="space-y-4 text-sm">
            <div className="p-4 bg-[#060d24]/80 rounded-xl border border-blue-400/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-sm font-bold text-white shadow-sm ring-1 ring-white/20">
                  {(selectedEmployee.full_name || 'E').trim().charAt(0).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">{selectedEmployee.full_name}</h4>
                  <p className="text-xs text-sky-400 font-mono mt-0.5">ID: {selectedEmployee.employee_id}</p>
                </div>
              </div>
              <Badge variant={selectedEmployee.is_active ? 'emerald' : 'rose'}>
                {selectedEmployee.is_active ? 'Active' : 'Inactive'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 bg-slate-950/50 rounded-xl border border-slate-800/80 flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-500 block mb-0.5">Mobile Number (Registered)</span>
                  <span className="text-slate-200 font-mono font-semibold">
                    +91 {(selectedEmployee.mobile_number || '').replace(/^\+91/, '').replace(/^\+/, '')}
                  </span>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/50 rounded-xl border border-slate-800/80 flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="text-slate-500 block mb-0.5">Email Address</span>
                  <span className="text-slate-200 break-all">{selectedEmployee.email || '—'}</span>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/50 rounded-xl border border-slate-800/80 sm:col-span-2 flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-500 block mb-0.5">Joining Date</span>
                  <span className="text-slate-200 font-mono">{formatIndiaDate(selectedEmployee.joining_date)}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 flex justify-end border-t border-slate-800/80">
              <Button variant="outline" onClick={() => setIsViewModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Excel Import Modal */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        title="Bulk Import Employees via Excel"
        description="Upload an .xlsx file with employee records"
      >
        <form onSubmit={handleBulkImport} className="space-y-4">
          <div className="p-4 bg-slate-950/80 rounded-xl border border-dashed border-slate-700 text-center">
            <Upload className="w-8 h-8 mx-auto text-blue-400 mb-2" />
            <p className="text-xs text-slate-300 font-medium">Choose Excel (.xlsx) file</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Columns: employee_id, full_name, mobile_number, email, department, designation
            </p>
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="mt-3 text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-500 cursor-pointer"
            />
          </div>

          {importResult && (
            <div className={`p-3 rounded-lg text-xs ${importResult.created_count > 0 ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300' : 'bg-rose-500/10 border border-rose-500/20 text-rose-300'}`}>
              <p className="font-semibold">{importResult.message}</p>
              {importResult.errors.length > 0 && (
                <ul className="mt-2 list-disc list-inside space-y-0.5 text-[11px] text-rose-400">
                  {importResult.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
            <Button type="button" variant="outline" onClick={() => setIsImportModalOpen(false)}>
              Close
            </Button>
            <Button type="submit" disabled={!importFile} isLoading={actionLoading}>
              Process Import
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDelete}
        title="Confirm Employee Deletion"
        description="Are you sure you want to remove this employee from SG ONE?"
        confirmText="Delete Employee"
        variant="danger"
        itemName={selectedEmployee?.full_name}
        itemBadge={selectedEmployee?.employee_id}
        infoCallout="Notice: This employee will no longer be able to log in or access internal company polls."
        isLoading={actionLoading}
      />

      {/* Add / Edit Admin Modal (implements /login/admin_user_signup form) */}
      <Modal
        isOpen={isAddAdminModalOpen || isEditAdminModalOpen}
        onClose={() => { setIsAddAdminModalOpen(false); setIsEditAdminModalOpen(false); }}
        title={isEditAdminModalOpen ? `Edit Admin (${selectedAdmin?.username || ''})` : 'Create Admin User'}
        description={
          isEditAdminModalOpen
            ? 'Update administrator credentials and control center access'
            : 'Authorized provisioning for system administration and live polling operations'
        }
        maxWidth="xl"
      >
        <AdminUserForm
          initialValues={adminInitialValues}
          onSubmit={handleSaveAdmin}
          onCancel={() => { setIsAddAdminModalOpen(false); setIsEditAdminModalOpen(false); }}
          submitLabel={isEditAdminModalOpen ? 'Save Changes' : 'Create Admin'}
          showStatusField={isEditAdminModalOpen}
          disableStatusField={isEditAdminModalOpen && selectedAdmin?.id === currentAdminId}
          layout="grid"
          isLoading={actionLoading}
          externalError={adminFormError}
        />
      </Modal>

      {/* View Admin Modal */}
      <Modal
        isOpen={isViewAdminModalOpen}
        onClose={() => setIsViewAdminModalOpen(false)}
        title="Administrator Profile Details"
        description="Authorized administrator record in SG ONE"
        maxWidth="lg"
      >
        {selectedAdmin && (
          <div className="space-y-4 text-sm">
            <div className="p-4 bg-[#060d24]/80 rounded-xl border border-blue-400/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-600 via-purple-500 to-sky-500 flex items-center justify-center text-sm font-bold text-white shadow-sm ring-1 ring-white/20">
                  {(selectedAdmin.full_name || selectedAdmin.username || 'A').trim().charAt(0).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">{selectedAdmin.full_name || selectedAdmin.username}</h4>
                  <p className="text-xs text-purple-300 font-mono mt-0.5">Username: {selectedAdmin.username}</p>
                </div>
              </div>
              <Badge variant={(selectedAdmin.is_active ?? true) ? 'emerald' : 'rose'}>
                {(selectedAdmin.is_active ?? true) ? 'Active' : 'Inactive'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 bg-slate-950/50 rounded-xl border border-slate-800/80 flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-500 block mb-0.5">Mobile Number</span>
                  <span className="text-slate-200 font-mono font-semibold">
                    {selectedAdmin.mobile_number
                      ? `+91 ${selectedAdmin.mobile_number.replace(/^\+91/, '').replace(/^\+/, '')}`
                      : '—'}
                  </span>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/50 rounded-xl border border-slate-800/80 flex items-start gap-2.5">
                <Briefcase className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-500 block mb-0.5">Designation</span>
                  <span className="text-slate-200 font-semibold">{selectedAdmin.designation || 'Management'}</span>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/50 rounded-xl border border-slate-800/80 flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="text-slate-500 block mb-0.5">Email Address</span>
                  <span className="text-slate-200 break-all">
                    {selectedAdmin.email && !selectedAdmin.email.endsWith('@companypulse.admin')
                      ? selectedAdmin.email
                      : '—'}
                  </span>
                </div>
              </div>
              <div className="p-3.5 bg-slate-950/50 rounded-xl border border-slate-800/80 flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-500 block mb-0.5">Created Date</span>
                  <span className="text-slate-200 font-mono">
                    {selectedAdmin.created_at ? formatIndiaDate(selectedAdmin.created_at) : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 flex justify-end border-t border-slate-800/80">
              <Button variant="outline" onClick={() => setIsViewAdminModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Admin Confirmation Modal */}
      <ConfirmModal
        isOpen={isDeleteAdminModalOpen}
        onClose={() => setIsDeleteAdminModalOpen(false)}
        onConfirm={handleDeleteAdmin}
        title="Confirm Administrator Deletion"
        description="Are you sure you want to remove this administrator from SG ONE?"
        confirmText="Delete Admin"
        variant="danger"
        itemName={selectedAdmin?.full_name || selectedAdmin?.username}
        itemBadge={selectedAdmin?.username}
        infoCallout="Notice: This administrator will immediately lose access to the SG ONE Admin Control Center."
        isLoading={actionLoading}
      />
    </div>
  );
};

export const ActiveEmployeesPage: React.FC = () => <EmployeeManagement initialStatusFilter="true" />;
export const InactiveEmployeesPage: React.FC = () => <EmployeeManagement initialStatusFilter="false" />;
