import React, { useState, useEffect } from 'react';
import { departmentApi } from '../../lib/api';
import { Department } from '../../types';
import { Button, Input, Card, Badge, Modal, ConfirmModal, PollLoadingScreen } from '../../components/ui';
import { Building2, Plus, Users, Edit, Trash2, Layers } from 'lucide-react';

export const DepartmentManagement: React.FC = () => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deptToDelete, setDeptToDelete] = useState<Department | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const loadDepartments = async () => {
    try {
      const data = await departmentApi.list();
      setDepartments(data);
    } catch (err) {
      console.error(err);
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    loadDepartments();
  }, []);

  const handleOpenAdd = () => {
    setEditingDept(null);
    setName('');
    setCode('');
    setDescription('');
    setError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (dept: Department) => {
    setEditingDept(dept);
    setName(dept.name);
    setCode(dept.code);
    setDescription(dept.description);
    setError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setError(null);
    try {
      if (editingDept) {
        await departmentApi.update(editingDept.id, { name, code, description });
      } else {
        await departmentApi.create({ name, code, description });
      }
      setIsModalOpen(false);
      loadDepartments();
    } catch (err: any) {
      setError(err.response?.data?.name?.[0] || err.response?.data?.code?.[0] || 'Failed to save department.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deptToDelete) return;
    setDeleteLoading(true);
    try {
      await departmentApi.delete(deptToDelete.id);
      setDeptToDelete(null);
      loadDepartments();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete department.');
    } finally {
      setDeleteLoading(false);
    }
  };

  if (initialLoading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0b241e] dark:text-white">
            Department{' '}
            <span
              className="italic font-semibold text-[#1c7c5c] dark:text-[#b8fee6]"
              style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
            >
              Management
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-[#546d64] dark:text-[#8eb0a5] mt-0.5">Configure organizational departments and target audience segments</p>
        </div>
        <Button onClick={handleOpenAdd} className="gap-2 rounded-full px-4">
          <Plus className="w-4 h-4" />
          <span>Add Department</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {departments.map((dept) => (
            <Card key={dept.id} className="flex flex-col justify-between hover:border-[#28a97d]/40 transition-all">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Badge variant="emerald">{dept.code}</Badge>
                  <div className="flex items-center gap-1.5 text-xs text-[#546d64] dark:text-[#8eb0a5]">
                    <Users className="w-3.5 h-3.5 text-[#197a5a] dark:text-[#9ef5d8]" />
                    <span>{dept.employee_count || 0} Employees</span>
                  </div>
                </div>
                <h3 className="text-lg font-bold text-[#0b241e] dark:text-white">{dept.name}</h3>
                <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1 line-clamp-2">
                  {dept.description || 'No description provided.'}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12 flex items-center justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => handleOpenEdit(dept)}>
                  <Edit className="w-3.5 h-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeptToDelete(dept)} className="text-rose-500 hover:text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </Card>
          ))}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingDept ? 'Edit Department' : 'Create New Department'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <Input
            label="Department Name"
            placeholder="e.g. Engineering"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            label="Department Code"
            placeholder="e.g. ENG"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            required
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#3a544b] dark:text-[#9ec2b6]">Description</label>
            <textarea
              rows={3}
              placeholder="Brief description of department scope..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white/90 dark:bg-[#071a15]/85 border border-[#0b241e]/14 dark:border-[#b8fee6]/16 rounded-xl text-sm text-[#0b241e] dark:text-[#ecf7f2] focus:outline-none focus:border-[#28a97d]"
            />
          </div>
          <div className="pt-3 flex justify-end gap-2 border-t border-[#0b241e]/10 dark:border-[#b8fee6]/12">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={actionLoading}>
              {editingDept ? 'Save Changes' : 'Create Department'}
            </Button>
          </div>
        </form>
      </Modal>
      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deptToDelete}
        onClose={() => !deleteLoading && setDeptToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Department Permanently?"
        description="Are you sure you want to delete this organizational department? Employees currently assigned to it will need re-assignment."
        confirmText="Delete Department"
        variant="danger"
        itemName={deptToDelete?.name}
        itemBadge={deptToDelete?.code}
        infoCallout="Notice: Active polls targeting this department will no longer include its audience."
        isLoading={deleteLoading}
      />
    </div>
  );
};
