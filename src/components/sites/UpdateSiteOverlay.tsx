'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Field } from '@/components/shared/Field';
import { SiteDetail, UpdateSitePayload, ProjectStatus } from '@/types/site';
import {
  getAllowedNextProjectStatuses,
  isProjectStatusLocked,
  normProjectStatus,
  PROJECT_STATUS_META,
} from '@/lib/utils/site-helpers';

interface UpdateSiteOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  site: SiteDetail | null;
  submitting: boolean;
  onSubmit: (payload: UpdateSitePayload) => Promise<void>;
}

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];


function toDateInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const raw = value.trim();

  // Already ISO (yyyy-MM-dd or full ISO timestamp)
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // "14th December 2026"
  const pretty = raw.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})$/);
  if (pretty) {
    const monthIdx = MONTHS.indexOf(pretty[2].toLowerCase());
    if (monthIdx !== -1) {
      const dd = pretty[1].padStart(2, '0');
      const mm = String(monthIdx + 1).padStart(2, '0');
      return `${pretty[3]}-${mm}-${dd}`;
    }
  }
  return '';
}

export function UpdateSiteOverlay({
  open, onOpenChange, site, submitting, onSubmit,
}: UpdateSiteOverlayProps) {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [tenderName, setTenderName] = useState('');            // site.description     <-> tenderName
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>(ProjectStatus.PLANNING);
  const [completionDate, setCompletionDate] = useState('');    // yyyy-MM-dd for the date input
  const [tenderer, setTenderer] = useState('');                // site.tendererName    <-> tendererName
  const [procuringEntity, setProcuringEntity] = useState('');  // site.inquiringEntity <-> procuringEntity
  const [error, setError] = useState<string | null>(null);

  const currentStatus = site ? normProjectStatus(site.projectStatus) : ProjectStatus.PLANNING;
  const initialDate   = useMemo(() => toDateInputValue(site?.completionDate), [site?.completionDate]);
  const locked        = isProjectStatusLocked(currentStatus);

  // Current status first, then the transitions the backend allows from it.
  const statusOptions = useMemo(
    () => [currentStatus, ...getAllowedNextProjectStatuses(currentStatus)],
    [currentStatus],
  );

  // Pre-fill every field with what the site already has each time the modal opens.
  useEffect(() => {
    if (!open || !site) return;
    setName(site.name ?? '');
    setLocation(site.location ?? '');
    setTenderName(site.description ?? '');
    setProjectStatus(normProjectStatus(site.projectStatus));
    setCompletionDate(toDateInputValue(site.completionDate));
    setTenderer(site.tendererName ?? '');
    setProcuringEntity(site.inquiringEntity ?? '');
    setError(null);
  }, [open, site]);

  const handleClose = (next: boolean) => {
    if (submitting) return;
    onOpenChange(next);
  };

  const handleSubmit = async () => {
    setError(null);

    const payload: UpdateSitePayload = {
      name: name.trim() || undefined,
      location: location.trim() || undefined,
      tenderName: tenderName.trim() || undefined,           // saved as description
      tendererName: tenderer.trim() || undefined,           // saved as tenderer_name
      procuringEntity: procuringEntity.trim() || undefined, // saved as inquiring_entity
    };

    // Backend enum is PLANNING / IN_PROGRESS / ON_HOLD / COMPLETED / CANCELLED.
    // Only send it when it actually changed.
    if (projectStatus !== currentStatus) {
      payload.projectStatus = projectStatus;
    }

    // Backend expects yyyy-MM-dd (or null to clear). Only send when changed.
    if (completionDate !== initialDate) {
      payload.completionDate = completionDate || null;
    }

    try {
      await onSubmit(payload);
    } catch (err) {
      // The hook rethrows on failure; show the reason instead of failing silently.
      setError(err instanceof Error ? err.message : 'Failed to update site');
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Update Site</DialogTitle>
          <DialogDescription>Edit this site&apos;s details</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>

          <Field label="Location">
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>

          <Field label="Tender Name">
            <Textarea
              value={tenderName}
              onChange={(e) => setTenderName(e.target.value)}
              rows={3}
            />
          </Field>

          <Field label="Project Status">
            {locked ? (
              <p className="text-sm px-3 py-2 rounded-md" style={{ background: 'var(--gv-glass-bg)', color: 'var(--gv-text-muted)' }}>
                {PROJECT_STATUS_META[currentStatus].label} — this project is closed and its status can no longer change.
              </p>
            ) : (
              <Select
                value={projectStatus}
                onValueChange={(v) => setProjectStatus(v as ProjectStatus)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((status) => (
                    <SelectItem key={status} value={status}>
                      {PROJECT_STATUS_META[status].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>

          <Field label="Completion Date">
            <Input
              type="date"
              className="scheme-dark"
              value={completionDate}
              onChange={(e) => setCompletionDate(e.target.value)}
            />
          </Field>

          <Field label="Tenderer">
            <Input value={tenderer} onChange={(e) => setTenderer(e.target.value)} />
          </Field>

          <Field label="Procuring Entity">
            <Input value={procuringEntity} onChange={(e) => setProcuringEntity(e.target.value)} />
          </Field>

          {error && (
            <p
              role="alert"
              className="text-sm px-3 py-2 rounded-md"
              style={{ background: 'rgba(239,68,68,0.15)', color: '#fca5a5' }}
            >
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleClose(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={submitting || !name.trim()}>
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            {submitting ? 'Saving…' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}