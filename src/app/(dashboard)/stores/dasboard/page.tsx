'use client';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Package, Wrench, ShoppingCart, AlertTriangle,
  ArrowLeftRight, Plus, BarChart3, X, Loader2,
  Ruler,
} from 'lucide-react';
import api from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { useUsers } from '@/hooks/users/useUsers';
import { useSiteStore } from '@/store/site-store';
import { API } from '@/lib/endpoints';
import { extractNestedList as extractList } from '@/lib/api-response';
import { fetchStoreTotals } from '@/lib/api/store';
import { submitTransfer } from '@/lib/api/transfers';
import type {
  StoreTotals, LowStockSite, MaterialCatalogItem, ToolCatalogItem,
  CreateTransferPayload,
} from '@/types/store';
import type { ModeOfTransport } from '@/types/transport';
import { ApproverSelect } from '@/components/permits/ApproverSelect';
import { SelectedApprover, toggleApproverIn } from '@/lib/utils/approvers';
import { transportLabel } from '@/lib/utils/transport-label';

function fmtKES(n: number) {
  return `KSH ${n.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

type Variant = 'default' | 'warn' | 'danger' | 'success' | 'info';

const BORDER_CLS: Record<Variant, string> = {
  default: 'border-[color:var(--border)]', warn: 'border-[color:var(--gv-border-warn)]',
  danger: 'border-[color:var(--gv-border-danger)]', success: 'border-[color:var(--gv-border-success)]',
  info: 'border-[color:var(--gv-border-info)]',
};

const ICON_CLS: Record<Variant, string> = {
  default: 'text-[color:var(--primary)]', warn: 'text-[color:var(--gv-text-warn)]',
  danger: 'text-[color:var(--destructive)]', success: 'text-[color:var(--gv-text-success)]',
  info: 'text-[color:var(--gv-text-info)]',
};

const VAL_CLS: Record<Variant, string> = {
  default: 'text-[color:var(--foreground)]', warn: 'text-[color:var(--gv-text-warn)]',
  danger: 'text-[color:var(--destructive)]', success: 'text-[color:var(--gv-text-success)]',
  info: 'text-[color:var(--gv-text-info)]',
};

interface StatCardProps { label: string; value: string | number; sub?: string; icon: React.ReactNode; variant?: Variant; badge?: string; }
function StatCard({ label, value, sub, icon, variant = 'default', badge }: StatCardProps) {
  return (
    <div className={`gv-card min-w-0 flex flex-col gap-4 ${BORDER_CLS[variant]}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="gv-icon-box"><span className={ICON_CLS[variant]}>{icon}</span></div>
        <div className="flex items-center gap-2">{badge && <span className="gv-tag text-[color:var(--gv-text-subtle)]">{badge}</span>}</div>
      </div>
      <div>
        <p className="gv-label break-words">{label}</p>
        <p className={`text-3xl font-bold tracking-tight ${VAL_CLS[variant]}`}>{value}</p>
        {sub && <p className="text-muted-foreground text-xs mt-1">{sub}</p>}
      </div>
    </div>
  );
}

function LowStockCard({ sites }: { sites: LowStockSite[] }) {
  return (
    <div className={`gv-card flex flex-col sm:flex-row gap-4 ${BORDER_CLS.default}`}>
      <div className="flex flex-col gap-4 sm:shrink-0 min-w-0">
        <div className="gv-icon-box"><span className={ICON_CLS.default}><AlertTriangle size={18} /></span></div>
        <div>
          <p className="gv-label sm:whitespace-nowrap">Sites with Low Stock</p>
          <p className={`text-3xl font-bold tracking-tight ${VAL_CLS.default}`}>{sites.length}</p>
        </div>
      </div>
      {sites.length > 0 && (
        <ul className="flex flex-col justify-center gap-1.5 sm:pl-4 sm:border-l border-[color:var(--border)] min-w-0">
          {sites.map(s => (
            <li key={s.siteId} className="flex items-center gap-3 text-xs">
              <span className="text-[color:var(--foreground)] truncate flex-1">{s.siteName}</span>
              <span className="gv-tag shrink-0 text-[color:var(--muted-foreground)]">{s.lowStockMaterialCount} item{s.lowStockMaterialCount !== 1 ? 's' : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface ActionBtnProps { label: string; icon: React.ReactNode; onClick: () => void; variant?: 'primary' | 'secondary'; }
function ActionBtn({ label, icon, onClick, variant = 'primary' }: ActionBtnProps) {
  const base = 'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all active:scale-[0.98] cursor-pointer';
  const cls = variant === 'primary' ? `${base} bg-[color:var(--primary)] text-[color:var(--primary-foreground)] hover:opacity-90` : `${base} gv-glass-bg gv-glass-border text-[color:var(--foreground)] hover:bg-[color:var(--muted)]`;
  return <button onClick={onClick} className={cls}>{icon}{label}</button>;
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-[color:var(--muted-foreground)] uppercase tracking-wider">
        {label}{required && <span className="text-[color:var(--destructive)] ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

const inputCls = 'w-full px-3 py-2 rounded-xl text-sm bg-[color:var(--muted)] border border-[color:var(--border)] text-[color:var(--foreground)] placeholder:text-[color:var(--muted-foreground)] focus:outline-none focus:border-[color:var(--primary)] focus:ring-1 focus:ring-[color:var(--primary)] transition-colors';

const numberInputCls = `${inputCls} [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-inner-spin-button]:m-0`;

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) { return <input {...props} className={inputCls} />; }
function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...props} rows={3} className={`${inputCls} resize-none`} />; }

function DarkSelect(props: React.SelectHTMLAttributes<HTMLSelectElement> & { children: React.ReactNode }) {
  const selectCls = 'w-full appearance-none px-3 py-2 pr-9 rounded-xl text-sm bg-[color:var(--gv-glass-bg)] border border-[color:var(--border)] text-[color:var(--foreground)] cursor-pointer outline-none transition-colors focus:border-[color:var(--primary)] focus:ring-1 focus:ring-[color:var(--primary)] hover:border-[color:var(--gv-glass-border)] [&>option]:bg-[#0d1528] [&>option]:text-white';
  return (
    <div className="relative">
      <select {...props} className={selectCls}>{props.children}</select>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--gv-text-subtle)] pointer-events-none">
        <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  elevated?: boolean;
  dimmed?: boolean;
}
function Overlay({ open, onClose, title, subtitle, icon, children, elevated = false, dimmed = false }: OverlayProps) {
  useEffect(() => { if (!open) return; const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [open, onClose]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);

  const backdropZ = elevated ? 'z-[60]' : 'z-40';
  const contentZ = elevated ? 'z-[70]' : 'z-50';

  return (
    <>
      <div onClick={onClose} className={`fixed inset-0 ${backdropZ} bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`} />
      <div className={`fixed inset-0 ${contentZ} flex items-center justify-center p-4 transition-opacity duration-300 ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`} aria-hidden={!open}>
        <div
          onClick={e => e.stopPropagation()}
          className={`flex flex-col w-full max-w-md max-h-[85vh] rounded-2xl gv-glass-bg border border-[color:var(--border)] shadow-2xl transition-all duration-300 ease-out
            ${open ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-95 opacity-0'}
            ${dimmed ? 'opacity-40 scale-[0.96] pointer-events-none' : ''}`}
        >
          <div className="flex items-start justify-between p-6 border-b border-[color:var(--border)]">
            <div className="flex items-center gap-3">
              <div className="gv-icon-box"><span className="text-[color:var(--primary)]">{icon}</span></div>
              <div><h2 className="text-base font-semibold text-[color:var(--foreground)]">{title}</h2>{subtitle && <p className="text-xs text-[color:var(--muted-foreground)] mt-0.5">{subtitle}</p>}</div>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[color:var(--muted)] text-[color:var(--muted-foreground)] transition-colors cursor-pointer"><X size={16} /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">{children}</div>
        </div>
      </div>
    </>
  );
}

function SubmitBtn({ loading, label }: { loading: boolean; label: string }) {
  return (
    <button type="submit" disabled={loading} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[color:var(--primary)] text-[color:var(--primary-foreground)] hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">
      {loading && <Loader2 size={15} className="animate-spin" />}{loading ? 'Saving…' : label}
    </button>
  );
}

type ToastType = 'success' | 'error';
interface ToastState { message: string; type: ToastType; id: number; }
function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  useEffect(() => { const t = setTimeout(onDismiss, 4000); return () => clearTimeout(t); }, [toast.id, onDismiss]);
  return (
    <div className={`fixed bottom-6 right-6 z-[80] flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium transition-all animate-in slide-in-from-bottom-2 ${toast.type === 'success' ? 'bg-[color:var(--gv-glass-bg,#1a1a2e)] border-[color:var(--gv-border-success)] text-[color:var(--gv-text-success)]' : 'bg-[color:var(--gv-glass-bg,#1a1a2e)] border-[color:var(--gv-border-danger)] text-[color:var(--destructive)]'}`}>
      {toast.message}
      <button onClick={onDismiss} className="ml-1 opacity-60 hover:opacity-100 cursor-pointer"><X size={13} /></button>
    </div>
  );
}

interface AddUnitOverlayProps { open: boolean; onClose: () => void; onSuccess?: (unit: { id: number; name: string; symbol: string }) => void; elevated?: boolean; }
function AddUnitOverlay({ open, onClose, onSuccess, elevated = false }: AddUnitOverlayProps) {
  const [form, setForm] = useState({ name: '', symbol: '', description: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => { setForm({ name: '', symbol: '', description: '' }); setError(null); onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Unit name is required.');
    setLoading(true); setError(null);
    try {
      const res = await api.post(API.materials.unitCreate, {
        name: form.name.trim(),
        symbol: form.symbol.trim() || undefined,
        description: form.description.trim() || undefined,
      });
      console.log('[AddUnit] create response:', res.data);
      onSuccess?.(res.data?.data ?? res.data);
      handleClose();
    } catch (err: unknown) {
      console.error('Unit creation failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to create unit';
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail ?? message);
    } finally { setLoading(false); }
  };

  return (
    <Overlay open={open} onClose={handleClose} title="Add Material Unit" subtitle="Define a measurement unit used when creating materials" icon={<Ruler size={18} />} elevated={elevated}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <Field label="Unit Name" required><TextInput placeholder="e.g. Kilogram, Litre, Bag" value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} /></Field>
        <Field label="Symbol"><TextInput placeholder="e.g. kg, L, bag" value={form.symbol} onChange={e => setForm(p => ({...p, symbol: e.target.value}))} /></Field>
        <Field label="Description"><Textarea placeholder="Optional notes about this unit…" value={form.description} onChange={e => setForm(p => ({...p, description: e.target.value}))} /></Field>
        {error && <p className="text-xs text-[color:var(--destructive)] bg-[color:var(--destructive)]/10 px-3 py-2 rounded-lg">{error}</p>}
        <div className="flex flex-col gap-2 pt-2">
          <SubmitBtn loading={loading} label="Create Unit" />
          <button type="button" onClick={handleClose} className="w-full py-2 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)] transition-colors cursor-pointer">Cancel</button>
        </div>
      </form>
    </Overlay>
  );
}

interface Unit { id: number; name: string; symbol: string; }
interface AddMaterialOverlayProps { open: boolean; onClose: () => void; onSuccess?: () => void; }

function AddMaterialOverlay({ open, onClose, onSuccess }: AddMaterialOverlayProps) {
  const [form, setForm] = useState({ name: '', description: '', unit_id: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addUnitOpen, setAddUnitOpen] = useState(false);

  const unitsApi = useApi(API.materials.unitAll, { params: { limit: 100, skip: 0 }, enabled: open });
  const units = extractList(unitsApi.data) as Unit[];
  const unitsLoading = unitsApi.loading;

  const handleClose = () => { setForm({ name: '', description: '', unit_id: '' }); setError(null); onClose(); };

  const handleUnitCreated = (unit: Unit) => {
    unitsApi.refetch();
    setForm(p => ({ ...p, unit_id: String(unit.id) }));
    setAddUnitOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Material name is required.');
    if (!form.unit_id) return setError('Please select a unit.');
    setLoading(true); setError(null);
    try {
      const res = await api.post(API.materials.materialAdd, {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        unit_id: Number(form.unit_id),
      });
      console.log('[AddMaterial] create response:', res.data);
      onSuccess?.();
      handleClose();
    } catch (err: unknown) {
      console.error('Material creation failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to create material';
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail ?? message);
    } finally { setLoading(false); }
  };

  return (
    <>
      <Overlay open={open} onClose={handleClose} title="Add Material" subtitle="Register a new material in the company catalogue" icon={<Package size={18} />} dimmed={addUnitOpen}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <Field label="Material Name" required><TextInput placeholder="e.g. Portland Cement" value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} /></Field>
          <Field label="Description"><Textarea placeholder="Optional description…" value={form.description} onChange={e => setForm(p => ({...p, description: e.target.value}))} /></Field>

          <Field label="Unit" required>
            <div className="flex gap-2">
              <div className="flex-1">
                {unitsLoading ? <div className={`${inputCls} flex items-center gap-2 text-[color:var(--muted-foreground)]`}><Loader2 size={14} className="animate-spin" /> Loading units…</div> : (
                  <DarkSelect value={form.unit_id} onChange={e => setForm(p => ({...p, unit_id: e.target.value}))}>
                    <option value="">Select unit…</option>
                    {units.map(u => <option key={u.id} value={u.id}>{u.name}{u.symbol ? ` (${u.symbol})` : ''}</option>)}
                  </DarkSelect>
                )}
              </div>
              <button type="button" onClick={() => setAddUnitOpen(true)} className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium bg-[color:var(--primary)] text-[color:var(--primary-foreground)] hover:opacity-90 transition-all cursor-pointer whitespace-nowrap">
                <Plus size={13} /> New Unit
              </button>
            </div>
          </Field>

          {error && <p className="text-xs text-[color:var(--destructive)] bg-[color:var(--destructive)]/10 px-3 py-2 rounded-lg">{error}</p>}

          <div className="flex flex-col gap-2 pt-2">
            <SubmitBtn loading={loading} label="Create Material" />
            <button type="button" onClick={handleClose} className="w-full py-2 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)] transition-colors cursor-pointer">Cancel</button>
          </div>
        </form>
      </Overlay>
      <AddUnitOverlay open={addUnitOpen} onClose={() => setAddUnitOpen(false)} onSuccess={handleUnitCreated} elevated />
    </>
  );
}

interface AddToolOverlayProps { open: boolean; onClose: () => void; onSuccess?: () => void; }
function AddToolOverlay({ open, onClose, onSuccess }: AddToolOverlayProps) {
  const [form, setForm] = useState({ name: '', description: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => { setForm({ name: '', description: '' }); setError(null); onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Tool name is required.');
    setLoading(true); setError(null);
    try {
      const res = await api.post(API.materials.toolAdd, {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
      });
      console.log('[AddTool] create response:', res.data);
      onSuccess?.();
      handleClose();
    } catch (err: unknown) {
      console.error('Tool creation failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to create tool';
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail ?? message);
    } finally { setLoading(false); }
  };

  return (
    <Overlay open={open} onClose={handleClose} title="Add Tool" subtitle="Register a new tool in the company catalogue" icon={<Wrench size={18} />}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <Field label="Tool Name" required><TextInput placeholder="e.g. Concrete Mixer" value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} /></Field>
        <Field label="Description"><Textarea placeholder="Optional description…" value={form.description} onChange={e => setForm(p => ({...p, description: e.target.value}))} /></Field>

        {error && <p className="text-xs text-[color:var(--destructive)] bg-[color:var(--destructive)]/10 px-3 py-2 rounded-lg">{error}</p>}

        <div className="flex flex-col gap-2 pt-2">
          <SubmitBtn loading={loading} label="Create Tool" />
          <button type="button" onClick={handleClose} className="w-full py-2 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)] transition-colors cursor-pointer">Cancel</button>
        </div>
      </form>
    </Overlay>
  );
}

interface TransferItemRow { material_id: string; quantity: string; }
interface TransferToolRow { tool_id: string; quantity: string; }

interface CreatedTransfer {
  id: number;
  status: string;
  pickUpPoint: string;
  dropOffPoint: string;
}

interface CreateTransferOverlayProps { open: boolean; onClose: () => void; onSuccess?: () => void; }
function CreateTransferOverlay({ open, onClose, onSuccess }: CreateTransferOverlayProps) {
  const { sites } = useSiteStore();
  const { users, isLoading: usersLoading } = useUsers();

  const materialsApi = useApi(API.materials.all, { params: { limit: 100, skip: 0 }, enabled: open });
  const materials = extractList(materialsApi.data) as MaterialCatalogItem[];
  const materialsLoading = materialsApi.loading;

  const toolsApi = useApi(API.materials.toolsAll, { params: { limit: 100, skip: 0 }, enabled: open });
  const tools = extractList(toolsApi.data) as ToolCatalogItem[];
  const toolsLoading = toolsApi.loading;

  const transportApi = useApi(API.transport.modesOfTransport, { enabled: open });
  const transportOptions = (extractList(transportApi.data) as ModeOfTransport[]).filter(t => t.is_active !== false);
  const transportLoading = transportApi.loading;

  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [sourceSiteId, setSourceSiteId] = useState('');
  const [destinationSiteId, setDestinationSiteId] = useState('');
  const [transportId, setTransportId] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<TransferItemRow[]>([{ material_id: '', quantity: '' }]);
  const [toolItems, setToolItems] = useState<TransferToolRow[]>([{ tool_id: '', quantity: '' }]);
  const [selectedApprovers, setSelectedApprovers] = useState<SelectedApprover[]>([]);
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdTransfer, setCreatedTransfer] = useState<CreatedTransfer | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleApprover = (user: (typeof users)[number]) => {
    setSelectedApprovers(prev => toggleApproverIn(prev, user));
  };

  const resetForm = () => {
    setStep('form');
    setSourceSiteId('');
    setDestinationSiteId('');
    setTransportId('');
    setNotes('');
    setItems([{ material_id: '', quantity: '' }]);
    setToolItems([{ tool_id: '', quantity: '' }]);
    setSelectedApprovers([]);
    setCreatedTransfer(null);
    setError(null);
  };

  const handleClose = () => { resetForm(); onClose(); };

  const updateItem = (idx: number, patch: Partial<TransferItemRow>) => {
    setItems(prev => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };
  const addItem = () => setItems(prev => [...prev, { material_id: '', quantity: '' }]);

  const updateToolItem = (idx: number, patch: Partial<TransferToolRow>) => {
    setToolItems(prev => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };
  const addToolItem = () => setToolItems(prev => [...prev, { tool_id: '', quantity: '' }]);
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!sourceSiteId) return setError('Please select a pickup point.');
    if (!destinationSiteId) return setError('Please select a destination site.');
    if (sourceSiteId === destinationSiteId) return setError('Pickup point and destination cannot be the same site.');

    const validItems = items
      .filter(r => r.material_id && Number(r.quantity) > 0)
      .map(r => ({ material_id: Number(r.material_id), quantity: Number(r.quantity) }));
    const validToolItems = toolItems
      .filter(r => r.tool_id && Number(r.quantity) > 0)
      .map(r => ({ tool_id: Number(r.tool_id), quantity: Number(r.quantity) }));

    if (validItems.length === 0 && validToolItems.length === 0) {
      return setError('Add at least one material or tool with a valid quantity.');
    }
    if (selectedApprovers.length === 0) {
      return setError('Please select at least one approver.');
    }

    setCreating(true);
    try {
      const payload: CreateTransferPayload = {
        source_site_id: Number(sourceSiteId),
        destination_site_id: Number(destinationSiteId),
        notes: notes.trim() || undefined,
        transport_id: transportId ? Number(transportId) : undefined,
        items: validItems,
        tool_items: validToolItems,
        approvers: selectedApprovers.map(a => ({ approver_id: a.userId, step_order: a.stepOrder })),
      };
      const res = await api.post(API.transfers.create, payload);
      const t = res.data?.data ?? res.data;
      setCreatedTransfer({
        id: t.id,
        status: t.status,
        pickUpPoint: sites.find(s => String(s.id) === sourceSiteId)?.name ?? '',
        dropOffPoint: sites.find(s => String(s.id) === destinationSiteId)?.name ?? '',
      });
      setStep('confirm');
    } catch (err: unknown) {
      console.error('Transfer creation failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to create transfer';
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail ?? message);
    } finally { setCreating(false); }
  };
  const handleSubmitTransfer = async () => {
    if (!createdTransfer) return;
    setError(null);
    setSubmitting(true);
    try {
      await submitTransfer(createdTransfer.id);
      onSuccess?.();
      handleClose();
    } catch (err: unknown) {
      console.error('Transfer submission failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to submit transfer';
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail ?? message);
    } finally { setSubmitting(false); }
  };
  const reviewMaterials = items
    .filter(r => r.material_id && Number(r.quantity) > 0)
    .map(r => {
      const m = materials.find(m => String(m.id) === r.material_id);
      return { name: m?.name ?? `Material #${r.material_id}`, quantity: Number(r.quantity), unit: m?.unit?.symbol };
    });
  const reviewTools = toolItems
    .filter(r => r.tool_id && Number(r.quantity) > 0)
    .map(r => {
      const t = tools.find(t => String(t.id) === r.tool_id);
      return { name: t?.name ?? `Tool #${r.tool_id}`, quantity: Number(r.quantity) };
    });
  const reviewTransport = transportId ? transportOptions.find(t => String(t.id) === transportId) : null;
  const reviewApprovers = selectedApprovers.slice().sort((a, b) => a.stepOrder - b.stepOrder);

  return (
    <Overlay
      open={open}
      onClose={handleClose}
      title={step === 'form' ? 'Create Transfer' : 'Confirm & Submit'}
      subtitle={step === 'form' ? 'Move materials or tools from your site to another' : 'Review before sending to approvers'}
      icon={<ArrowLeftRight size={18} />}
    >
      {step === 'form' && (
        <form onSubmit={handleCreate} className="flex flex-col gap-5">
          <Field label="Pickup Point" required>
            <DarkSelect value={sourceSiteId} onChange={e => setSourceSiteId(e.target.value)}>
              <option value="">Select pickup site…</option>
              {sites.filter(s => String(s.id) !== destinationSiteId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </DarkSelect>
          </Field>

          <Field label="Destination Site" required>
            <DarkSelect value={destinationSiteId} onChange={e => setDestinationSiteId(e.target.value)}>
              <option value="">Select destination site…</option>
              {sites.filter(s => String(s.id) !== sourceSiteId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </DarkSelect>
          </Field>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs font-medium text-[color:var(--muted-foreground)] uppercase tracking-wider">Materials</label>
              <button type="button" onClick={addItem} className="flex items-center gap-1 text-xs font-medium text-[color:var(--primary)] hover:opacity-80 cursor-pointer"><Plus size={12} /> Add material</button>
            </div>
            {materialsLoading ? (
              <div className={`${inputCls} flex items-center gap-2 text-[color:var(--muted-foreground)]`}><Loader2 size={14} className="animate-spin" /> Loading materials…</div>
            ) : items.map((row, idx) => (
              <div key={idx} className="flex flex-col gap-2 p-3 rounded-xl border border-[color:var(--border)]">
                <DarkSelect value={row.material_id} onChange={e => updateItem(idx, { material_id: e.target.value })}>
                  <option value="">Select material…</option>
                  {materials.map(m => <option key={m.id} value={m.id}>{m.name}{m.unit?.symbol ? ` (${m.unit.symbol})` : ''}</option>)}
                </DarkSelect>
                <input type="number" min="0" step="any" placeholder="Qty" value={row.quantity} onChange={e => updateItem(idx, { quantity: e.target.value })} className={numberInputCls} />
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs font-medium text-[color:var(--muted-foreground)] uppercase tracking-wider">Tools</label>
              <button type="button" onClick={addToolItem} className="flex items-center gap-1 text-xs font-medium text-[color:var(--primary)] hover:opacity-80 cursor-pointer"><Plus size={12} /> Add tool</button>
            </div>
            <p className="text-xs text-[color:var(--muted-foreground)]">Add at least one material or tool.</p>
            {toolsLoading && toolItems.length > 0 ? (
              <div className={`${inputCls} flex items-center gap-2 text-[color:var(--muted-foreground)]`}><Loader2 size={14} className="animate-spin" /> Loading tools…</div>
            ) : toolItems.map((row, idx) => (
              <div key={idx} className="flex flex-col gap-2 p-3 rounded-xl border border-[color:var(--border)]">
                <DarkSelect value={row.tool_id} onChange={e => updateToolItem(idx, { tool_id: e.target.value })}>
                  <option value="">Select tool…</option>
                  {tools.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </DarkSelect>
                <input type="number" min="0" step="1" placeholder="Qty" value={row.quantity} onChange={e => updateToolItem(idx, { quantity: e.target.value })} className={numberInputCls} />
              </div>
            ))}
          </div>

          <ApproverSelect users={users} selected={selectedApprovers} onToggle={toggleApprover} loading={usersLoading} />

          <Field label="Transport">
            {transportLoading ? (
              <div className={`${inputCls} flex items-center gap-2 text-[color:var(--muted-foreground)]`}><Loader2 size={14} className="animate-spin" /> Loading transport…</div>
            ) : (
              <DarkSelect value={transportId} onChange={e => setTransportId(e.target.value)}>
                <option value="">No transport assigned</option>
                {transportOptions.map(t => <option key={t.id} value={t.id}>{transportLabel(t)}</option>)}
              </DarkSelect>
            )}
          </Field>

          <Field label="Notes"><Textarea placeholder="Optional notes about this transfer…" value={notes} onChange={e => setNotes(e.target.value)} /></Field>

          {error && <p className="text-xs text-[color:var(--destructive)] bg-[color:var(--destructive)]/10 px-3 py-2 rounded-lg">{error}</p>}

          <div className="flex flex-col gap-2 pt-2">
            <SubmitBtn loading={creating} label="Continue to Review" />
            <button type="button" onClick={handleClose} className="w-full py-2 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)] transition-colors cursor-pointer">Cancel</button>
          </div>
        </form>
      )}

      {step === 'confirm' && createdTransfer && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4 p-4 rounded-xl border border-[color:var(--border)]">
            <div>
              <p className="gv-label">Pickup Point</p>
              <p className="text-sm text-[color:var(--foreground)]">{createdTransfer.pickUpPoint}</p>
            </div>
            <div>
              <p className="gv-label">Destination</p>
              <p className="text-sm text-[color:var(--foreground)]">{createdTransfer.dropOffPoint}</p>
            </div>
            <div>
              <p className="gv-label">Status</p>
              <p className="text-sm text-[color:var(--gv-text-warn)]">Draft — becomes Pending after you submit</p>
            </div>
            <div>
              <p className="gv-label">Transport</p>
              <p className="text-sm text-[color:var(--foreground)]">
                {reviewTransport ? transportLabel(reviewTransport) : 'Not assigned'}
              </p>
            </div>
            <div>
              <p className="gv-label">Driver</p>
              <p className="text-sm text-[color:var(--foreground)]">
                {reviewTransport?.driver
                  ? `${reviewTransport.driver.first_name} ${reviewTransport.driver.last_name}`.trim()
                  : 'Not assigned'}
              </p>
            </div>
          </div>

          {reviewMaterials.length > 0 && (
            <div className="flex flex-col gap-2 p-4 rounded-xl border border-[color:var(--border)]">
              <p className="gv-label">Materials</p>
              {reviewMaterials.map((m, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="text-[color:var(--foreground)]">{m.name}</span>
                  <span className="text-[color:var(--muted-foreground)] tabular-nums">{m.quantity}{m.unit ? ` ${m.unit}` : ''}</span>
                </div>
              ))}
            </div>
          )}

          {reviewTools.length > 0 && (
            <div className="flex flex-col gap-2 p-4 rounded-xl border border-[color:var(--border)]">
              <p className="gv-label">Tools</p>
              {reviewTools.map((t, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="text-[color:var(--foreground)]">{t.name}</span>
                  <span className="text-[color:var(--muted-foreground)] tabular-nums">{t.quantity}</span>
                </div>
              ))}
            </div>
          )}

          {reviewApprovers.length > 0 && (
            <div className="flex flex-col gap-2 p-4 rounded-xl border border-[color:var(--border)]">
              <p className="gv-label">Approvers</p>
              {reviewApprovers.map((a) => (
                <div key={a.userId} className="flex items-center justify-between text-sm">
                  <span className="text-[color:var(--foreground)]">{a.name}</span>
                  <span className="text-[color:var(--muted-foreground)]">Step {a.stepOrder}</span>
                </div>
              ))}
            </div>
          )}

          {notes.trim() && (
            <div className="flex flex-col gap-1 p-4 rounded-xl border border-[color:var(--border)]">
              <p className="gv-label">Notes</p>
              <p className="text-sm text-[color:var(--foreground)]">{notes.trim()}</p>
            </div>
          )}

          <div className="rounded-xl px-4 py-3 text-xs text-[color:var(--gv-text-warn)] bg-[color:var(--gv-border-warn)]/10 border border-[color:var(--gv-border-warn)]">
            Once submitted, this transfer is sent to the approval chain and can no longer be edited.
          </div>

          {error && <p className="text-xs text-[color:var(--destructive)] bg-[color:var(--destructive)]/10 px-3 py-2 rounded-lg">{error}</p>}

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={() => setStep('form')} className="flex-1 py-2.5 rounded-lg text-sm font-medium gv-glass-bg gv-glass-border text-[color:var(--foreground)] hover:bg-[color:var(--muted)] cursor-pointer">
              Edit
            </button>
            <button
              type="button"
              onClick={handleSubmitTransfer}
              disabled={submitting}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold bg-[color:var(--primary)] text-[color:var(--primary-foreground)] hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 size={15} className="animate-spin" />}
              {submitting ? 'Submitting…' : 'Submit for Approval'}
            </button>
          </div>
        </div>
      )}
    </Overlay>
  );
}

type OverlayKey = 'material' | 'tool' | 'unit' | 'transfer' | null;

export default function StoreDashboardPage() {
  const [totals, setTotals] = useState<StoreTotals | null>(null);
  const [loadingTotals, setLoadingTotals] = useState(true);
  const [totalsError, setTotalsError] = useState<string | null>(null);
  const [activeOverlay, setActiveOverlay] = useState<OverlayKey>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastId = useRef(0);

  const showToast = useCallback((message: string, type: ToastType) => {
    setToast({ message, type, id: ++toastId.current });
  }, []);

  const loadTotals = useCallback(() => {
    setLoadingTotals(true);
    setTotalsError(null);
    fetchStoreTotals()
      .then(setTotals)
      .catch((err) => {
        console.error('Failed to fetch store totals:', err);
        setTotalsError(err instanceof Error ? err.message : 'Failed to load store totals');
      })
      .finally(() => setLoadingTotals(false));
  }, []);

  useEffect(() => {
    loadTotals();
  }, [loadTotals]);

  const cards = useMemo(() => {
    const d = totals;
    return [
      { key: 'orders', label: 'Total Orders', value: d?.totalOrders ?? 0, sub: 'Across all sites', icon: <ShoppingCart size={18} /> },
      { key: 'materials', label: 'Total Materials', value: d?.totalMaterialQuantity ?? 0, sub: 'Total quantity across all sites', icon: <Package size={18} /> },
      { key: 'tools', label: 'Total Tools', value: d?.totalToolsQuantity ?? 0, sub: 'All sites combined', icon: <Wrench size={18} /> },
      { key: 'transfers', label: 'Total Transfers', value: d?.totalTransfers ?? 0, sub: 'Material transfers', icon: <ArrowLeftRight size={18} /> },
      { key: 'damaged', label: 'Damaged Tools', value: d?.totalDamagedTools ?? 0, sub: 'Tools marked as damaged', icon: <Wrench size={18} /> },
      { key: 'hire_cost', label: 'Total Hire Cost', value: fmtKES(d?.totalHireCost ?? 0), sub: 'Active tool hire across all sites', icon: <BarChart3 size={18} /> },
    ];
  }, [totals]);

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="gv-eyebrow">Store</p>
            <h1 className="text-2xl font-bold mt-1">Dashboard</h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <ActionBtn label="Create Transfer" icon={<ArrowLeftRight size={15} />} variant="primary" onClick={() => setActiveOverlay('transfer')} />
            <ActionBtn label="Add Unit" icon={<Plus size={15} />} variant="primary" onClick={() => setActiveOverlay('unit')} />
            <ActionBtn label="Add Material" icon={<Plus size={15} />} onClick={() => setActiveOverlay('material')} />
            <ActionBtn label="Add Tool" icon={<Plus size={15} />} onClick={() => setActiveOverlay('tool')} />
          </div>
        </div>

        <p className="text-lg text-[color:var(--muted-foreground)]">Company's wide overview of all figures aggregate across every active site.</p>

        {totalsError && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[color:var(--gv-border-danger)] bg-[color:var(--gv-border-danger)]/10">
            <AlertTriangle size={16} className="text-[color:var(--destructive)] flex-shrink-0" />
            <p className="text-sm text-[color:var(--destructive)]">
              Couldn't load store totals — {totalsError}
            </p>
          </div>
        )}

        {loadingTotals ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="gv-card h-[124px] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {cards.slice(0, 1).map(({ key, ...c }) => <StatCard key={key} {...c} />)}
            <LowStockCard sites={totals?.lowStockSites ?? []} />
            {cards.slice(1).map(({ key, ...c }) => <StatCard key={key} {...c} />)}
          </div>
        )}
      </div>

      <AddUnitOverlay open={activeOverlay === 'unit'} onClose={() => setActiveOverlay(null)} onSuccess={() => showToast('Unit created successfully.', 'success')} />
      <AddMaterialOverlay open={activeOverlay === 'material'} onClose={() => setActiveOverlay(null)} onSuccess={() => showToast('Material created successfully.', 'success')} />
      <AddToolOverlay open={activeOverlay === 'tool'} onClose={() => setActiveOverlay(null)} onSuccess={() => showToast('Tool created successfully.', 'success')} />
      <CreateTransferOverlay open={activeOverlay === 'transfer'} onClose={() => setActiveOverlay(null)} onSuccess={() => { showToast('Transfer created successfully.', 'success'); loadTotals(); }} />

      {toast && <Toast toast={toast} onDismiss={() => setToast(null)} />}
    </>
  );
}