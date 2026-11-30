import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useDialogStore } from '../store/useDialogStore';
import { api } from '../api/client';
import type { Branch } from '../types';
import { X, User as UserIcon, Calendar, Building2, Save, Loader2 } from 'lucide-react';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, setUser } = useAuthStore();
  const { showAlert } = useDialogStore();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [branchId, setBranchId] = useState(user?.branch_id || 'CB_TH_01');
  const [dateOfBirth, setDateOfBirth] = useState(user?.date_of_birth || '');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      api.getBranches().then(setBranches).catch(() => {});
      api.getMe()
        .then((me) => {
          setFullName(me.full_name || '');
          setBranchId(me.branch_id || 'CB_TH_01');
          setDateOfBirth(me.date_of_birth || '');
          setUser(me);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    try {
      const res = await api.updateMyProfile({
        full_name: fullName.trim(),
        branch_id: branchId,
        date_of_birth: dateOfBirth || undefined,
      });
      setUser(res.user);
      await showAlert('Thành công', res.message || 'Đã cập nhật hồ sơ cá nhân!', 'success');
      onClose();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Không thể cập nhật hồ sơ', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <form
        onSubmit={handleSave}
        className="bg-white text-slate-900 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200 relative space-y-5"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>

        <div>
          <h3 className="text-lg font-black text-slate-900">Hồ Sơ Cá Nhân</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Cập nhật họ tên, ngày tháng năm sinh và chi bộ sinh hoạt
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Họ và tên</label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full min-w-0 max-w-full box-border pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-party-red"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Ngày tháng năm sinh</label>
            <div className="relative overflow-hidden rounded-xl">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="block w-full min-w-0 max-w-full appearance-none box-border pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-party-red"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Chi bộ sinh hoạt</label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full min-w-0 max-w-full box-border pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-party-red"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl shadow-md flex items-center space-x-1.5 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Lưu hồ sơ</span>
          </button>
        </div>
      </form>
    </div>
  );
};
