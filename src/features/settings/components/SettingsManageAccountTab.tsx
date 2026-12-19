import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ChevronRight, Trash2, UserX } from 'lucide-react';
import Avatar from '../../../components/ui/Avatar';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { SkeletonRows } from '../../../components/ui/Skeleton';
import { authApi, storeSessionHint, useSession } from '../../../lib/auth-client';
import { isDemoMode } from '../../../lib/demo/demo-store';
import type { User } from '../../auth/types/auth.types';

type AccountAction = 'deactivate' | 'close';

export const SettingsManageAccountTab = ({ user }: { user: User }) => {
  const { data: session } = useSession();
  const token = session?.session?.token;
  const demo = isDemoMode();
  const [action, setAction] = useState<AccountAction | null>(null);
  const [password, setPassword] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const closing = action === 'close';
  const groups = useQuery({
    queryKey: ['ownedGroupsForAccountClosure', user.id],
    queryFn: () => authApi.getOwnedGroupsForClosure(token),
    enabled: closing && !demo,
    retry: false,
  });
  const canClose = groups.isSuccess && !groups.isFetching && groups.data.length === 0;

  const open = (nextAction: AccountAction | null) => {
    setAction(nextAction);
    setPassword('');
    setError('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!action || !password || processing || demo || (closing && !canClose)) return;
    setProcessing(true);
    setError('');
    try {
      if (closing) await authApi.deleteAccount({ password }, token);
      else await authApi.deactivateAccount({ password }, token);
      storeSessionHint('signed-out');
      window.location.replace('/login');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'We couldn’t update your account. Try again.');
      if (closing && error instanceof Error && 'status' in error && error.status === 409) {
        void groups.refetch();
      }
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white sm:text-3xl">Manage account</h1>
      <section aria-label="Profile" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-[#242526] sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={user.image} alt="" size="md" />
          <div className="min-w-0">
            <p className="break-words font-semibold">{user.name}</p>
            <p className="break-all text-sm text-gray-600 dark:text-gray-300">{user.email}</p>
          </div>
        </div>
        <Link to="/settings?tab=PERSONAL" className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-semibold hover:bg-gray-200 dark:bg-[#343536] dark:hover:bg-gray-700">
          Edit personal details
        </Link>
      </section>

      <section aria-labelledby="account-control-heading" className="space-y-3">
        <h2 id="account-control-heading" className="text-lg font-semibold">Account ownership and control</h2>
        {demo && <p className="text-sm text-gray-600 dark:text-gray-300">Sign in to manage your account.</p>}
        <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-[#242526]">
          <button type="button" disabled={demo} onClick={() => open('deactivate')}
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-gray-50 disabled:opacity-60 dark:hover:bg-[#2c2d2e] sm:p-5">
            <UserX size={22} aria-hidden="true" className="shrink-0 text-gray-600 dark:text-gray-300" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Deactivate account</span>
              <span className="mt-1 block text-sm text-gray-600 dark:text-gray-300">
                Hide your profile and posts until you sign in again.
              </span>
            </span>
            <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-gray-500" />
          </button>
          <button type="button" disabled={demo} onClick={() => open('close')}
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-gray-50 disabled:opacity-60 dark:hover:bg-[#2c2d2e] sm:p-5">
            <Trash2 size={22} aria-hidden="true" className="shrink-0 text-red-700 dark:text-red-400" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Close account permanently</span>
              <span className="mt-1 block text-sm text-gray-600 dark:text-gray-300">
                Remove your profile and private kitchen data and end access to this account.
              </span>
            </span>
            <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-gray-500" />
          </button>
        </div>
      </section>

      <Modal isOpen={Boolean(action)} onClose={() => { if (!processing) open(null); }}
        title={closing ? 'Close account permanently' : 'Deactivate account'} maxWidth="max-w-lg">
        <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
          <div className="space-y-2 text-sm text-gray-700 dark:text-gray-200">
            {closing ? (
              <>
                <p>Closing is permanent. Your profile, sign-in methods, drafts, cookbooks, saved recipes, pantry, and meal plans will be removed. All devices will be signed out.</p>
                <p>Your posts will be hidden. Comments on other people’s posts can remain under “Deleted member.” Heshel retains records needed for shared discussions and moderation.</p>
              </>
            ) : (
              <p>Your profile and posts, including recipes, will be hidden and all devices will be signed out. Sign in again to restore your account. Comments on other people’s posts can remain visible.</p>
            )}
          </div>

          {closing && groups.isPending && <SkeletonRows label="Checking group ownership" />}
          {closing && groups.isError && (
            <div role="alert" className="flex flex-wrap items-center gap-2">
              <span>Couldn’t check your group ownership.</span>
              <Button variant="secondary" size="sm" onClick={() => void groups.refetch()}>Try again</Button>
            </div>
          )}
          {closing && groups.data && groups.data.length > 0 && (
            <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
              <p className="font-semibold">Transfer ownership before closing your account.</p>
              <p>The new owner must accept the invitation. Unarchive any archived groups before starting the transfer.</p>
              <ul className="max-h-48 space-y-2 overflow-y-auto">
                {groups.data.map((group) => (
                  <li key={group.slug}>
                    <Link to={`/group/${encodeURIComponent(group.slug)}/manage/settings`} className="font-medium underline">
                      {group.name}{group.status === 'ARCHIVED' ? ' (archived)' : ''}
                    </Link>
                  </li>
                ))}
              </ul>
              <Button variant="secondary" size="sm" disabled={groups.isFetching} onClick={() => void groups.refetch()}>
                Check ownership again
              </Button>
            </div>
          )}

          {(!closing || canClose) && (
            <label className="block text-sm font-medium">
              Current password
              <input type="password" autoComplete="current-password" required value={password} disabled={processing}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-xl border border-gray-300 bg-transparent px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-[#e02f21] dark:border-gray-700" />
            </label>
          )}
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" disabled={processing} onClick={() => open(null)}>Cancel</Button>
            {(!closing || canClose) && (
              <Button type="submit" variant="danger" disabled={!password || processing} loading={processing}>
                {closing ? 'Close account permanently' : 'Deactivate account'}
              </Button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default SettingsManageAccountTab;
