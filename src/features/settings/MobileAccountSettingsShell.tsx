import React from 'react';
import { MobileAccountSettings } from '../../../apps/mobile/src/features/settings/MobileAccountSettings';
import { api } from '../../api';
import { useToast } from '../../components/ui';

type Props = {
  user: unknown;
  profileForm: { name: string; phone: string; address: string; role: string };
  setProfileForm: React.Dispatch<React.SetStateAction<Props['profileForm']>>;
  handleProfileSave: (e: React.FormEvent) => void;
  profileSubmitting: boolean;
};

export function MobileAccountSettingsShell({
  user,
  profileForm,
  setProfileForm,
  handleProfileSave,
  profileSubmitting,
}: Props) {
  const { toast } = useToast();
  const [pw, setPw] = React.useState({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
  const [delPw, setDelPw] = React.useState('');
  const onPwChange = (field: string, val: string) => setPw(p => ({ ...p, [field]: val }));
  const onUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw.currentPassword || !pw.newPassword || !pw.confirmNewPassword) {
      toast('All password fields required', 'error');
      return;
    }
    if (pw.newPassword !== pw.confirmNewPassword) {
      toast('New passwords do not match', 'error');
      return;
    }
    try {
      const changeFn = (api.auth as unknown as Record<string, (c: string, n: string) => Promise<void>>).changePassword;
      if (!changeFn) {
        toast('Password change not available', 'error');
        return;
      }
      await changeFn(pw.currentPassword, pw.newPassword);
      toast('Password updated', 'success');
      setPw({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Password update failed', 'error');
    }
  };
  const onDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delPw) {
      toast('Enter your password to confirm', 'error');
      return;
    }
    try {
      const delFn = (api.auth as unknown as Record<string, (p: string) => Promise<void>>).deleteAccount;
      if (!delFn) {
        toast('Account deletion not available', 'error');
        return;
      }
      await delFn(delPw);
      toast('Account deleted', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };
  const u = user as { name?: string; email?: string; role?: string } | null;
  return (
    <MobileAccountSettings
      userName={u?.name || u?.email || 'User'}
      userEmail={u?.email || ''}
      userRole={u?.role || 'Admin'}
      profileForm={profileForm}
      onProfileField={(f, v) => setProfileForm(p => ({ ...p, [f]: v }))}
      onSavePersonal={handleProfileSave}
      onSaveContact={handleProfileSave}
      profileSubmitting={profileSubmitting}
      passwordForm={pw}
      onPasswordField={onPwChange}
      onUpdatePassword={onUpdatePassword}
      deletePassword={delPw}
      onDeletePassword={setDelPw}
      onDeleteAccount={onDelete}
    />
  );
}
