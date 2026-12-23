'use client';

import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { ROUTES } from '@/lib/routes';
import { useDepartmentOptions } from '@/hooks/department/use-department-options';
import { Role, NewUserFormState } from '@/types/users';
import { fetchRoles, fetchUsers, getCachedRoles, createUser, assignUserToDepartment } from '@/lib/api/users';
import { getApiErrorMessage } from '@/lib/api/api-error';

const initialForm: NewUserFormState = {
  first_name:    '',
  last_name:     '',
  email:         '',
  phone_no:      '',
  role_id:       '',
  department_id: '',
  site_ids:      null,
};

export function useCreateUser() {
  const router = useRouter();
  const [roles, setRoles] = useState<Role[]>(() => getCachedRoles() ?? []);
  const [rolesLoading, setRolesLoading] = useState<boolean>(() => getCachedRoles() === null);
  const [rolesError, setRolesError] = useState<string | null>(null);

  const { departments, isLoading: departmentsLoading } = useDepartmentOptions();
  const [form, setForm] = useState<NewUserFormState>(initialForm);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const cached = getCachedRoles();
    if (cached) {
      setRolesLoading(false);
      return;
    }
    setRolesLoading(true);
    fetchRoles()
      .then(setRoles)
      .catch((err) => {
        console.error('Failed to fetch roles:', err);
        setRolesError(getApiErrorMessage(err, 'Failed to load roles.'));
      })
      .finally(() => setRolesLoading(false));
  }, []);

  const updateField = (key: keyof NewUserFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const email = form.email.trim().toLowerCase();
    try {
      // Catch a duplicate before hitting the create endpoint (best effort — the server still decides)
      const existing = await fetchUsers().catch(() => []);
      if (email && existing.some((u) => (u.email ?? '').trim().toLowerCase() === email)) {
        setError('A user with this email already exists.');
        setIsLoading(false);
        return;
      }
    } catch {
      /* ignore — fall through to the server check */
    }

    let newUserId: number | undefined;
    try {
      ({ id: newUserId } = await createUser(form));
    } catch (err: unknown) {
      const message = getApiErrorMessage(err, 'Failed to create user');
      setError(/exist|already|taken|duplicate|unique|in use/i.test(message)
        ? 'A user with this email already exists.'
        : message);
      setIsLoading(false);
      return;
    }

    try {
      if (form.department_id && newUserId) {
        await assignUserToDepartment(form.department_id, [newUserId]);
      }

      // createUser() already clears ENTITY_CACHE_KEYS.users itself
      router.push(ROUTES.users.dashboard);
    } catch (err: unknown) {
      // The user was created — only the department link failed, so don't leave them on a form
      // that would now fail with "email already exists" if resubmitted.
      toast.warning(`User created, but the department couldn't be assigned: ${getApiErrorMessage(err, 'unknown error')}`);
      router.push(ROUTES.users.dashboard);
    } finally {
      setIsLoading(false);
    }
  };

  return {
    roles, rolesLoading, rolesError,
    departments, departmentsLoading,
    form, updateField, handleSubmit, isLoading, error,
  };
}