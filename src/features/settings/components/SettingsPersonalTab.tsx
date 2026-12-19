import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AtSign, Briefcase, CalendarDays, GraduationCap, Mail, MapPin, Phone, User, type LucideIcon } from 'lucide-react';
import Button from '../../../components/ui/Button';
import { useSession } from '../../../lib/auth-client';
import { useAuth } from '../../../context/AuthContext';
import { profileApi } from '../../profile/api/profile.api';
import { PROFILE_QUERY_KEY, profileQueryKey, useUserProfileQuery } from '../../profile/hooks/useProfileQueries';
import type { UpdateProfilePayload, UserProfile } from '../../profile/types/profile.types';
import type { User as AuthUser } from '../../auth/types/auth.types';

const fieldClass = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-base text-gray-900 focus-visible:border-[#e02f21] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#e02f21] dark:border-gray-700 dark:bg-[#3a3b3c] dark:text-white';
const panelClass = 'space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-[#242526]';
const labelClass = 'mb-1 block text-base font-semibold text-gray-700 dark:text-gray-200';

const audiences = [
  { value: 'PUBLIC', label: 'Public' },
  { value: 'FRIENDS', label: 'Friends' },
  { value: 'PRIVATE', label: 'Only me' },
] as const;

function profileFields(profile: UserProfile) {
  return {
    name: profile.name || '',
    username: (profile.username || '').replace(/^@/, ''),
    phone: profile.phone || '',
    birthDate: profile.birthDate?.slice(0, 10) || '',
    emailVisibility: profile.emailVisibility ?? profile.contactVisibility ?? 'PUBLIC',
    phoneVisibility: profile.phoneVisibility ?? profile.contactVisibility ?? 'PUBLIC',
    birthdayVisibility: profile.birthdayVisibility ?? 'FRIENDS',
    city: profile.city || '',
    work: profile.work || '',
    education: profile.education || '',
    bio: profile.bio || '',
  };
}

type FormFields = ReturnType<typeof profileFields>;
type VisibilityField = 'emailVisibility' | 'phoneVisibility' | 'birthdayVisibility';
type TextField = Exclude<keyof FormFields, VisibilityField | 'bio'>;

const fields: Record<TextField, { label: string; icon: LucideIcon; placeholder?: string; type?: string; maxLength?: number; autoComplete?: string }> = {
  name: { label: 'Full name', icon: User, maxLength: 70, autoComplete: 'name' },
  username: { label: 'Username', icon: AtSign, placeholder: 'chef_rahima', maxLength: 31, autoComplete: 'username' },
  phone: { label: 'Phone number', icon: Phone, placeholder: '+880 1700 000000', type: 'tel', autoComplete: 'tel' },
  birthDate: { label: 'Date of birth', icon: CalendarDays, type: 'date', autoComplete: 'bday' },
  city: { label: 'City or location', icon: MapPin, placeholder: 'Dhaka, Bangladesh' },
  work: { label: 'Work or culinary role', icon: Briefcase, placeholder: 'Home chef' },
  education: { label: 'Education', icon: GraduationCap, placeholder: 'University of Dhaka' },
};

function SettingsPersonalForm({ profile, user, token }: { profile: UserProfile; user: AuthUser; token?: string | null }) {
  const client = useQueryClient();
  const { updateUser, refetchUser } = useAuth();
  const [edits, setEdits] = useState<Partial<FormFields>>({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ text: string; error?: boolean }>();
  const initial = profileFields(profile);
  const values = { ...initial, ...edits };

  const change = (field: keyof FormFields, value: string) => {
    setEdits((previous) => {
      const next = { ...previous };
      if (value === initial[field]) delete next[field];
      else next[field] = value;
      return next;
    });
    setResult(undefined);
  };

  const textField = (field: TextField) => {
    const { label, icon: Icon, type = 'text', placeholder, maxLength, autoComplete } = fields[field];
    return (
      <div className="min-w-0">
        <label className={labelClass} htmlFor={`personal-${field}`}>{label}</label>
        <div className="relative">
          <Icon size={17} className="pointer-events-none absolute left-3 top-3.5 text-gray-500 dark:text-gray-400" aria-hidden="true" />
          <input id={`personal-${field}`} className={`${fieldClass} pl-9`} type={type} placeholder={placeholder}
            autoComplete={autoComplete}
            required={field === 'name'} minLength={field === 'username' ? 3 : undefined} maxLength={maxLength}
            max={field === 'birthDate' ? new Date().toISOString().slice(0, 10) : undefined}
            value={values[field]} onChange={(event) => change(field, event.target.value)} />
        </div>
        {field === 'username' && (
          <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
            Use 3–30 letters, numbers, or underscores. Leave blank to use your default handle.
          </p>
        )}
      </div>
    );
  };

  const visibilityField = (field: VisibilityField, label: string) => (
    <div>
      <label className={labelClass} htmlFor={`personal-${field}`}>{label}</label>
      <select id={`personal-${field}`} className={fieldClass} value={values[field]}
        onChange={(event) => change(field, event.target.value)}>
        {audiences.map(({ value, label: option }) => <option key={value} value={value}>{option}</option>)}
      </select>
    </div>
  );

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !Object.keys(edits).length) return;

    const input: UpdateProfilePayload = Object.fromEntries(Object.entries(edits).map(([key, value]) => [
      key, key === 'birthDate' && !value ? null : value.trim(),
    ]));

    setSaving(true);
    setResult(undefined);
    try {
      const { data: saved } = await profileApi.updateProfile(input, token);
      if (!saved) throw new Error('The server didn’t confirm your changes.');

      const ownerKey = profileQueryKey('me', user.id);
      await client.cancelQueries({ queryKey: ownerKey, exact: true });
      client.setQueryData<UserProfile>(ownerKey, (current) => ({ ...(current ?? profile), ...saved }));
      void client.invalidateQueries({
        predicate: ({ queryKey, state }) => queryKey[0] === PROFILE_QUERY_KEY &&
          queryKey[1] !== 'me' && (state.data as UserProfile | undefined)?.id === saved.id,
      });
      updateUser?.(saved);
      void refetchUser?.();
      setEdits({});
      setResult({ text: 'Personal details saved.' });
    } catch (error) {
      setResult({ text: error instanceof Error ? error.message : 'Couldn’t save your personal details.', error: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <fieldset disabled={saving} className="min-w-0 space-y-5">
        <section className={panelClass} aria-labelledby="personal-identity">
          <h3 className="text-lg font-semibold" id="personal-identity">Identity</h3>
          <div className="grid gap-4 sm:grid-cols-2">{textField('name')}{textField('username')}</div>
        </section>

        <section className={panelClass} aria-labelledby="personal-contact">
          <h3 className="text-lg font-semibold" id="personal-contact">Contact information</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 space-y-4">
              <div>
                <label className={labelClass} htmlFor="personal-email">Login email</label>
                <div className="relative">
                  <Mail size={17} className="pointer-events-none absolute left-3 top-3.5 text-gray-500 dark:text-gray-400" aria-hidden="true" />
                  <input id="personal-email" className={`${fieldClass} pl-9 text-gray-500`} type="email" readOnly value={profile.email || user.email} />
                </div>
              </div>
              {visibilityField('emailVisibility', 'Who can see your email?')}
            </div>
            <div className="min-w-0 space-y-4">
              {textField('phone')}
              {visibilityField('phoneVisibility', 'Who can see your phone number?')}
            </div>
          </div>
        </section>

        <section className={panelClass} aria-labelledby="personal-birthday">
          <h3 className="text-lg font-semibold" id="personal-birthday">Birthday</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {textField('birthDate')}
            {visibilityField('birthdayVisibility', 'Who can see your birthday?')}
          </div>
        </section>

        <section className={panelClass} aria-labelledby="personal-about">
          <h3 className="text-lg font-semibold" id="personal-about">About you</h3>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {textField('city')}{textField('work')}{textField('education')}
          </div>
          <div>
            <label className={labelClass} htmlFor="personal-bio">Culinary bio</label>
            <textarea id="personal-bio" className={`${fieldClass} resize-y`} rows={3} value={values.bio}
              onChange={(event) => change('bio', event.target.value)} />
          </div>
        </section>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {result && (
          <p role={result.error ? 'alert' : 'status'} className={`mr-auto text-sm ${result.error ? 'text-red-700 dark:text-red-300' : 'text-gray-700 dark:text-gray-300'}`}>
            {result.text}
          </p>
        )}
        <Button type="submit" loading={saving} disabled={!Object.keys(edits).length} className="w-full sm:w-auto">
          Save changes
        </Button>
      </div>
    </form>
  );
}

export default function SettingsPersonalTab({ user }: { user: AuthUser }) {
  const { data: session } = useSession();
  const token = session?.session?.token;
  const profile = useUserProfileQuery('me', token);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Personal details</h2>
      {profile.data ? (
        <SettingsPersonalForm key={user.id} profile={profile.data} user={user} token={token} />
      ) : profile.isPending ? (
        <div className="space-y-4" role="status" aria-label="Loading personal details">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={`${panelClass} h-32 animate-pulse bg-gray-100 dark:bg-gray-800`} />
          ))}
        </div>
      ) : (
        <div className={`${panelClass} flex flex-wrap items-center justify-between gap-3`} role="status">
          <p>Couldn’t load your personal details.</p>
          <Button variant="secondary" onClick={() => void profile.refetch()}>Try again</Button>
        </div>
      )}
    </div>
  );
}
