'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ENTITY_CACHE_KEYS, readEntityCacheItem } from '@/lib/api/cache';
import type { SiteBrief } from '@/types/site';
import { createTask } from '@/lib/api/quality';
import { extractErrorMessage } from '@/lib/utils/extract-error-message';
import { ROUTES } from '@/lib/routes';

interface TaskFormState {
  name: string;
  description: string;
  start_date: string;
  end_date: string;
}

const emptyForm = (): TaskFormState => ({ name: '', description: '', start_date: '', end_date: '' });

export function useCreateTaskForm() {
  const router = useRouter();
  const params = useParams();
  const siteId = Number(params.siteId);

  const [form, setForm]             = useState<TaskFormState>(emptyForm());
  const [site, setSite]             = useState<SiteBrief | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]           = useState<string | null>(null);

  useEffect(() => {
    if (!siteId) return;
    const cached = readEntityCacheItem<SiteBrief>(ENTITY_CACHE_KEYS.sites, siteId);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cached) setSite(cached);
  }, [siteId]);

  const updateField = useCallback((field: keyof TaskFormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const dateRangeSummary = useMemo(() => {
    if (!form.start_date || !form.end_date) return null;
    const start = new Date(form.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const end = new Date(form.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${start} → ${end}`;
  }, [form.start_date, form.end_date]);

  const canSubmit = !submitting && !!form.name.trim() && !!form.start_date && !!form.end_date;

  const handleSubmit = useCallback(async () => {
    if (!form.name.trim()) { setError('Task name is required'); return; }
    if (!siteId)            { setError('Missing site context'); return; }
    if (!form.start_date)   { setError('Start date is required'); return; }
    if (!form.end_date)     { setError('End date is required'); return; }
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (form.start_date < today) { setError('Start date cannot be in the past'); return; }
    if (form.end_date < form.start_date) { setError('End date cannot be before the start date'); return; }

    setSubmitting(true);
    setError(null);
    try {
      await createTask({
        name:        form.name.trim(),
        description: form.description.trim() || undefined,
        site_id:     siteId,
        start_date:  form.start_date,
        end_date:    form.end_date,
      });
      router.push(ROUTES.quality.siteDetail(siteId));
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to create task'));
      setSubmitting(false);
    }
  }, [form, siteId, router]);

  const goBack = useCallback(() => router.push(ROUTES.quality.siteDetail(siteId)), [router, siteId]);

  return {
    siteId,
    site,
    form,
    updateField,
    dateRangeSummary,
    canSubmit,
    submitting,
    error,
    handleSubmit,
    goBack,
  };
}