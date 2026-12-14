import { KeyRound, Plus, Tag, Trash2, UserCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { authApi, categoryApi } from '../api/endpoints';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  inputClassName
} from '../components/common/UiPrimitives';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';
import { useToastStore } from '../store/toastStore';
import { Category, ThemePreference, TransactionType } from '../types';
import { paiseToRupees } from '../utils/format';

export function SettingsPage() {
  const { user, setUser } = useAuthStore();
  const { setTheme } = useThemeStore();
  const pushToast = useToastStore((s) => s.push);

  const [name, setName] = useState(user?.name || '');
  const [incomeTarget, setIncomeTarget] = useState(
    user ? String(paiseToRupees(user.monthlyIncomeTargetPaise)) : '0'
  );
  const [themePref, setThemePref] = useState<ThemePreference>(
    user?.themePreference || 'light'
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<TransactionType>('expense');
  const [catColor, setCatColor] = useState('#10b981');
  const [creatingCat, setCreatingCat] = useState(false);

  const loadCategories = async () => {
    try {
      const list = await categoryApi.list();
      setCategories(list);
    } catch {
      // Handled silently
    }
  };

  useEffect(() => {
    void loadCategories();
  }, []);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authApi.updateProfile({
        name,
        monthlyIncomeTarget: Number(incomeTarget || 0),
        themePreference: themePref
      });
      setUser(updated);
      setTheme(updated.themePreference);
      pushToast({ title: 'Profile updated', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not update profile',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPwd(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      pushToast({ title: 'Password updated successfully', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Password update failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setSavingPwd(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCat(true);
    try {
      const created = await categoryApi.create({
        name: catName,
        type: catType,
        color: catColor
      });
      setCategories((prev) => [...prev, created]);
      setCatName('');
      pushToast({ title: `Category "${created.name}" created`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Category creation failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setCreatingCat(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await categoryApi.remove(id);
      setCategories((prev) => prev.filter((c) => c._id !== id));
      pushToast({ title: 'Category deleted', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Cannot delete category',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  return (
    <div>
      <PageHeader
        title="Profile & Settings"
        subtitle="Manage your profile, security credentials, theme, and custom categories."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-bold">Profile Preferences</h2>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Email Address
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className={`${inputClassName} opacity-60`}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                  Monthly Income Target (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={incomeTarget}
                  onChange={(e) => setIncomeTarget(e.target.value)}
                  className={inputClassName}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                  Theme Preference
                </label>
                <select
                  value={themePref}
                  onChange={(e) => setThemePref(e.target.value as ThemePreference)}
                  className={inputClassName}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </select>
              </div>
            </div>

            <Button type="submit" loading={savingProfile}>
              Save Profile
            </Button>
          </form>
        </Card>

        <Card>
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-bold">Change Password</h2>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                New Password (min. 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClassName}
              />
            </div>
            <Button type="submit" loading={savingPwd}>
              Update Password
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <Tag className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-bold">Custom &amp; Default Categories</h2>
          </div>

          <form
            onSubmit={handleCreateCategory}
            className="mb-6 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slatebg-850 sm:grid-cols-4"
          >
            <input
              type="text"
              required
              placeholder="New category name"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className={inputClassName}
            />
            <select
              value={catType}
              onChange={(e) => setCatType(e.target.value as TransactionType)}
              className={inputClassName}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500">Color</label>
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="h-10 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slatebg-900"
              />
            </div>
            <Button type="submit" loading={creatingCat}>
              <Plus className="h-4 w-4" /> Add Category
            </Button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <div
                key={cat._id}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <div>
                    <p className="text-sm font-semibold">{cat.name}</p>
                    <p className="text-[11px] uppercase text-slate-400">{cat.type}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {cat.isDefault && <Badge>Default</Badge>}
                  <button
                    type="button"
                    onClick={() => void handleDeleteCategory(cat._id)}
                    aria-label={`Delete ${cat.name}`}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
