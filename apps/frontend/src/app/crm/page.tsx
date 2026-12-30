'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CreateCrmLeadSchema,
  type CrmAssigneeDto,
  type CrmLeadDto,
  type CrmLostReasonDto,
  type CrmStageDto,
  type CrmTeamDto,
  type PartnerDto,
} from '@erp/shared';
import { Mail, Phone, Star, Trophy, XCircle } from 'lucide-react';
import { ProtectedShell } from '@/components/layout/protected-shell';
import {
  ControlPanel,
  DataListView,
  FormViewShell,
  KanbanBoardView,
  type ErpViewMode,
  type KanbanColumn,
} from '@/components/views';
import { apiFetch, ApiError } from '@/lib/api-client';
import { StageMenu } from './stage-menu';
import { CrmDataMenu } from './data-menu';

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function QuickOpportunity({ partners, close, save }: {
  partners: PartnerDto[];
  close: () => void;
  save: (data: { name: string; partnerId: string | null; contactName: string | null; email: string | null; phone: string | null; expectedRevenue: number; priority: number }) => Promise<boolean>;
}) {
  const [partnerId, setPartnerId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputClass = 'w-full rounded border border-slate-300 px-2 py-1.5 text-xs';
  return (
    <form className="mb-2.5 space-y-2 rounded-lg border border-slate-300 bg-white p-3 shadow-sm" onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return;
      setBusy(true);
      setError('');
      const partner = partners.find((p) => p.id === partnerId);
      const ok = await save({ name: name.trim(), partnerId: partnerId || null, contactName: partner?.name ?? null, email: email.trim() || null, phone: phone.trim() || null, expectedRevenue: Number(amount) || 0, priority: 1 });
      setBusy(false);
      if (ok) close();
      else setError('Không thể thêm cơ hội. Kiểm tra thông tin và thử lại.');
    }}>
      <label className="block text-xs">Liên hệ
        <select className={inputClass} value={partnerId} onChange={(e) => {
          const p = partners.find((item) => item.id === e.target.value);
          setPartnerId(e.target.value);
          setEmail(p?.email ?? '');
          setPhone(p?.phone ?? '');
        }}>
          <option value="">Chọn liên hệ</option>
          {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <input autoFocus required placeholder="Tên cơ hội..." className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
      <input type="email" placeholder="Email liên hệ" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="tel" placeholder="Số điện thoại" className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
      <div className="flex items-center gap-2">
        <input type="number" min={0} placeholder="Số tiền (₫)" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="rounded bg-[#714b67] px-3 py-1 text-xs font-semibold text-white">Thêm</button>
        <button type="button" onClick={close} className="px-2 text-xs">Hủy</button>
      </div>
    </form>
  );
}

export default function CrmPage() {
  const [foldedStages, setFoldedStages] = useState<string[]>([]);
  const [newStageOpen, setNewStageOpen] = useState(false);
  const [newStageName, setNewStageName] = useState('');
  const [newStageProbability, setNewStageProbability] = useState('10');
  const [stageError, setStageError] = useState('');
  const [stageSaving, setStageSaving] = useState(false);
  const router = useRouter();
  const [stages, setStages] = useState<CrmStageDto[]>([]);
  const [teams, setTeams] = useState<CrmTeamDto[]>([]);
  const [lostReasons, setLostReasons] = useState<CrmLostReasonDto[]>([]);
  const [assignees, setAssignees] = useState<CrmAssigneeDto[]>([]);
  const [partners, setPartners] = useState<PartnerDto[]>([]);
  const [leads, setLeads] = useState<CrmLeadDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>(['active']);
  const [viewMode, setViewMode] = useState<ErpViewMode>('kanban');
  const [selected, setSelected] = useState<CrmLeadDto | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lost modal
  const [lostModalOpen, setLostModalOpen] = useState(false);
  const [lostReasonId, setLostReasonId] = useState('');
  const [lostNote, setLostNote] = useState('');

  const [form, setForm] = useState({
    name: '',
    type: 'opportunity' as 'lead' | 'opportunity',
    stageId: '',
    teamId: '',
    assigneeId: '',
    partnerId: '',
    contactName: '',
    email: '',
    phone: '',
    expectedRevenue: '',
    probability: '10',
    priority: 1,
    description: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stageList, teamList, reasonList, assigneeList, partnerList, leadList] =
        await Promise.all([
          apiFetch<CrmStageDto[]>('/crm/stages'),
          apiFetch<CrmTeamDto[]>('/crm/teams'),
          apiFetch<CrmLostReasonDto[]>('/crm/lost-reasons'),
          apiFetch<CrmAssigneeDto[]>('/crm/assignees').catch(() => []),
          apiFetch<PartnerDto[]>('/contacts').catch(() => []),
          apiFetch<CrmLeadDto[]>('/crm/leads'),
        ]);
      setStages(stageList);
      setTeams(teamList);
      setLostReasons(reasonList);
      setAssignees(assigneeList);
      setPartners(partnerList);
      setLeads(leadList);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không tải được dữ liệu CRM.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (activeFilters.length > 0 && !activeFilters.includes(l.state)) {
        return false;
      }
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        (l.contactName ?? '').toLowerCase().includes(q) ||
        (l.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [leads, search, activeFilters]);

  const kanbanColumns: KanbanColumn<CrmLeadDto>[] = useMemo(() => {
    const accents: Array<NonNullable<KanbanColumn<CrmLeadDto>['accentColor']>> = [
      'slate',
      'sky',
      'amber',
      'emerald',
      'purple',
    ];
    return stages.map((st, idx) => ({
      id: st.id,
      title: st.name,
      accentColor: st.isWon ? 'emerald' : accents[idx % accents.length],
      items: filtered.filter((l) => l.stageId === st.id),
    }));
  }, [stages, filtered]);

  const openNew = (defaultStageId?: string) => {
    setSelected(null);
    setCreating(true);
    setError(null);
    const stage =
      stages.find((s) => s.id === defaultStageId) || stages[0] || null;
    setForm({
      name: '',
      type: 'opportunity',
      stageId: stage?.id ?? '',
      teamId: teams[0]?.id ?? '',
      assigneeId: '',
      partnerId: '',
      contactName: '',
      email: '',
      phone: '',
      expectedRevenue: '',
      probability: String(stage?.defaultProbability ?? 10),
      priority: 1,
      description: '',
    });
  };

  const openEdit = (lead: CrmLeadDto) => {
    setCreating(false);
    setSelected(lead);
    setError(null);
    setForm({
      name: lead.name,
      type: lead.type,
      stageId: lead.stageId ?? '',
      teamId: lead.teamId ?? '',
      assigneeId: lead.assigneeId ?? '',
      partnerId: lead.partnerId ?? '',
      contactName: lead.contactName ?? '',
      email: lead.email ?? '',
      phone: lead.phone ?? '',
      expectedRevenue: String(lead.expectedRevenue),
      probability: String(lead.probability),
      priority: lead.priority,
      description: lead.description ?? '',
    });
  };

  const handleSave = async () => {
    setError(null);
    const payload = {
      name: form.name.trim(),
      type: form.type,
      stageId: form.stageId || null,
      teamId: form.teamId || null,
      assigneeId: form.assigneeId || null,
      partnerId: form.partnerId || null,
      contactName: form.contactName.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      expectedRevenue: Number(form.expectedRevenue || 0),
      probability: Number(form.probability || 0),
      priority: form.priority,
      description: form.description.trim() || null,
    };
    const parsed = CreateCrmLeadSchema.safeParse(payload);
    if (!parsed.success) {
      setError('Vui lòng kiểm tra lại thông tin cơ hội (Tên, Email, Doanh thu).');
      return;
    }

    setSaving(true);
    try {
      if (selected) {
        const updated = await apiFetch<CrmLeadDto>(`/crm/leads/${selected.id}`, {
          method: 'PATCH',
          body: JSON.stringify(parsed.data),
        });
        setSelected(updated);
      } else {
        const created = await apiFetch<CrmLeadDto>('/crm/leads', {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        });
        setCreating(false);
        setSelected(created);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lưu cơ hội thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveCard = async (itemId: string, toStageId: string) => {
    setLeads((prev) =>
      prev.map((l) => (l.id === itemId ? { ...l, stageId: toStageId } : l)),
    );
    try {
      await apiFetch<CrmLeadDto>(`/crm/leads/${itemId}/move-stage`, {
        method: 'POST',
        body: JSON.stringify({ stageId: toStageId }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Chuyển giai đoạn thất bại.');
      await loadAll();
    }
  };

  const handleQuickAdd = async (stageId: string, title: string) => {
    try {
      await apiFetch<CrmLeadDto>('/crm/leads', {
        method: 'POST',
        body: JSON.stringify({
          name: title,
          type: 'opportunity',
          stageId,
          teamId: teams[0]?.id ?? null,
          expectedRevenue: 0,
        }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Thêm nhanh thất bại.');
    }
  };

  const handleMarkWon = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await apiFetch<CrmLeadDto>(`/crm/leads/${selected.id}/won`, {
        method: 'POST',
      });
      setSelected(updated);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể đánh dấu Thắng.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmLost = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await apiFetch<CrmLeadDto>(
        `/crm/leads/${selected.id}/lost`,
        {
          method: 'POST',
          body: JSON.stringify({
            lostReasonId: lostReasonId || null,
            lostNote: lostNote.trim() || null,
          }),
        },
      );
      setSelected(updated);
      setLostModalOpen(false);
      setLostNote('');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể đánh dấu Thua.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await apiFetch(`/crm/leads/${selected.id}`, { method: 'DELETE' });
      setSelected(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Lưu trữ thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<CrmLeadDto, unknown>[] = [
    { accessorKey: 'name', header: 'Cơ hội / Lead' },
    { accessorKey: 'stageName', header: 'Giai đoạn' },
    {
      accessorKey: 'expectedRevenue',
      header: 'Doanh thu kỳ vọng',
      cell: ({ row }) => formatVnd(row.original.expectedRevenue),
    },
    {
      accessorKey: 'probability',
      header: 'Xác suất',
      cell: ({ row }) => `${row.original.probability}%`,
    },
    {
      accessorKey: 'weightedRevenue',
      header: 'Doanh thu có trọng số',
      cell: ({ row }) => (
        <span className="font-semibold text-[#714b67]">
          {formatVnd(row.original.weightedRevenue)}
        </span>
      ),
    },
    {
      accessorKey: 'state',
      header: 'Trạng thái',
      cell: ({ row }) => {
        const s = row.original.state;
        const badge =
          s === 'won'
            ? 'bg-emerald-50 text-emerald-700'
            : s === 'lost'
              ? 'bg-rose-50 text-rose-700'
              : 'bg-sky-50 text-sky-700';
        const label =
          s === 'won' ? 'Thắng' : s === 'lost' ? 'Thua' : 'Đang theo dõi';
        return (
          <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${badge}`}>
            {label}
          </span>
        );
      },
    },
  ];

  const isFormOpen = creating || selected !== null;

  return (
    <ProtectedShell>
      <ControlPanel
        breadcrumbActions={!isFormOpen ? <CrmDataMenu leads={filtered} reload={loadAll} /> : undefined}
        extraActions={<Link href="/crm/archived" className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#714b67]">Đã lưu trữ</Link>}
        breadcrumbs={[
          {
            label: 'CRM Pipeline',
            onClick: () => {
              setSelected(null);
              setCreating(false);
            },
          },
          ...(isFormOpen
            ? [{ label: selected ? selected.name : 'Cơ hội mới' }]
            : []),
        ]}
        newLabel="Mới"
        onNew={() => openNew()}
        searchQuery={search}
        onSearchChange={setSearch}
        filters={[
          { id: 'active', label: 'Đang mở' },
          { id: 'won', label: 'Đã thắng' },
          { id: 'lost', label: 'Đã thua' },
        ]}
        activeFilters={activeFilters}
        onToggleFilter={(id) =>
          setActiveFilters((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          )
        }
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        enabledViews={isFormOpen ? [] : ['kanban', 'list']}
      />

      {error && (
        <div className="w-full border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 sm:px-6">
          {error}
        </div>
      )}

      {isFormOpen ? (
        <FormViewShell
          title={selected ? form.name : 'Cơ hội kinh doanh mới'}
          subtitle={
            selected
              ? `Doanh thu trọng số: ${formatVnd(selected.weightedRevenue)}`
              : 'Pipeline CRM'
          }
          statuses={stages.map((s) => ({ id: s.id, label: s.name }))}
          activeStatus={form.stageId}
          actions={[
            {
              label: saving ? 'Đang lưu...' : 'Lưu',
              variant: 'primary',
              disabled: saving || !form.name.trim(),
              onClick: () => void handleSave(),
            },
            ...(selected
              ? [
                  {
                    label: 'Tạo báo giá mới',
                    variant: 'secondary' as const,
                    onClick: () =>
                      router.push(
                        `/sales?new=1&opportunityId=${selected.id}${
                          selected.partnerId
                            ? `&partnerId=${selected.partnerId}`
                            : ''
                        }`,
                      ),
                  },
                  {
                    label: 'Thắng',
                    variant: 'primary' as const,
                    disabled: saving || selected.state === 'won',
                    onClick: () => void handleMarkWon(),
                  },
                  {
                    label: 'Thua',
                    variant: 'danger' as const,
                    disabled: saving || selected.state === 'lost',
                    onClick: () => {
                      setLostReasonId(lostReasons[0]?.id ?? '');
                      setLostModalOpen(true);
                    },
                  },
                  {
                    label: 'Lưu trữ',
                    variant: 'secondary' as const,
                    disabled: saving,
                    onClick: () => void handleArchive(),
                  },
                ]
              : []),
            {
              label: 'Quay lại',
              variant: 'secondary',
              onClick: () => {
                setSelected(null);
                setCreating(false);
              },
            },
          ]}
          leftFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tên cơ hội *
                </label>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Khách hàng (Contacts)
                </label>
                <select
                  value={form.partnerId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const p = partners.find((x) => x.id === pid);
                    setForm({
                      ...form,
                      partnerId: pid,
                      contactName: p?.name || form.contactName,
                      email: p?.email || form.email,
                      phone: p?.phone || form.phone,
                    });
                  }}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="">-- Chọn khách hàng --</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Doanh thu kỳ vọng (₫)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.expectedRevenue}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        expectedRevenue: e.target.value
                          .replace(/[^0-9]/g, '')
                          .replace(/^0+(?=\d)/, ''),
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Xác suất chốt (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.probability}
                    onChange={(e) =>
                      setForm({ ...form, probability: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            </div>
          }
          rightFields={
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Giai đoạn
                </label>
                <select
                  value={form.stageId}
                  onChange={(e) => setForm({ ...form, stageId: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Nhân viên phụ trách
                </label>
                <select
                  value={form.assigneeId}
                  onChange={(e) =>
                    setForm({ ...form, assigneeId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="">-- Chưa phân công --</option>
                  {assignees.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.email})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          }
          tabs={[
            {
              id: 'notes',
              label: 'Ghi chú nội bộ',
              content: (
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Mô tả nhu cầu khách hàng, lịch sử trao đổi..."
                  className="w-full rounded-md border border-slate-300 p-2.5 text-sm"
                />
              ),
            },
          ]}
          chatter={
            selected ? { resModel: 'crm.lead', resId: selected.id } : undefined
          }
        />
      ) : loading ? (
        <div className="p-6 text-sm text-slate-500">Đang tải Pipeline CRM...</div>
      ) : viewMode === 'kanban' ? (
        <KanbanBoardView
          columns={kanbanColumns}
          onAddColumn={() => { setNewStageName(''); setNewStageProbability('10'); setStageError(''); setNewStageOpen(true); }}
          foldedColumns={foldedStages}
          onUnfold={(id) => setFoldedStages((old) => old.filter((x) => x !== id))}
          renderColumnActions={(id) => {
            const stage = stages.find((s) => s.id === id);
            return stage ? <StageMenu stage={stage} teams={teams} assignees={assignees} reload={loadAll}
              fold={() => setFoldedStages((old) => [...old, id])} /> : null;
          }}
          getAmount={(item) => item.expectedRevenue}
          formatAmount={formatVnd}
          onMoveCard={(itemId, toCol) => void handleMoveCard(itemId, toCol)}
          onQuickAdd={(colId, title) => void handleQuickAdd(colId, title)}
          renderQuickAdd={(stageId, close) => (
            <QuickOpportunity partners={partners} close={close} save={async (data) => {
              try {
                const parsed = CreateCrmLeadSchema.safeParse({
                  ...data, type: 'opportunity', stageId, teamId: teams[0]?.id ?? null,
                });
                if (!parsed.success) return false;
                await apiFetch<CrmLeadDto>('/crm/leads', {
                  method: 'POST',
                  body: JSON.stringify(parsed.data),
                });
                await loadAll();
                return true;
              } catch {
                return false;
              }
            }} />
          )}
          onCardClick={openEdit}
          renderCard={(item) => (
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {item.name}
                </p>
                {item.state === 'won' && (
                  <Trophy className="h-4 w-4 shrink-0 text-emerald-600" />
                )}
                {item.state === 'lost' && (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#714b67]">
                  {formatVnd(item.expectedRevenue)}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  {item.probability}%
                </span>
              </div>
              {(item.email || item.phone) && (
                <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-slate-500">
                  {item.email && (
                    <span className="inline-flex items-center gap-1 truncate">
                      <Mail className="h-3 w-3" /> {item.email}
                    </span>
                  )}
                  {item.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3 w-3" /> {item.phone}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        />
      ) : (
        <div className="p-4 sm:p-6">
          <DataListView
            data={filtered}
            columns={columns}
            enableCsvExport
            csvFileName="crm-pipeline.csv"
            onRowClick={openEdit}
          />
        </div>
      )}

      {/* Lost Reason Modal */}
      {lostModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">
              Đánh dấu Cơ hội Thua
            </h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Lý do thua
                </label>
                <select
                  value={lostReasonId}
                  onChange={(e) => setLostReasonId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="">-- Chọn lý do --</option>
                  {lostReasons.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Ghi chú thêm
                </label>
                <textarea
                  rows={3}
                  value={lostNote}
                  onChange={(e) => setLostNote(e.target.value)}
                  className="w-full rounded-md border border-slate-300 p-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLostModalOpen(false)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmLost()}
                className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Xác nhận Thua
              </button>
            </div>
          </div>
        </div>
      )}
      {newStageOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <form role="dialog" aria-modal="true" className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl" onSubmit={async (e) => {
          e.preventDefault();
          if (!newStageName.trim()) return;
          setStageSaving(true); setStageError('');
          try {
            await apiFetch('/crm/stages', { method: 'POST', body: JSON.stringify({
              name: newStageName.trim(), defaultProbability: Number(newStageProbability),
              sequence: Math.max(0, ...stages.map((s) => s.sequence)) + 10,
            }) });
            setNewStageOpen(false); await loadAll();
          } catch (err) { setStageError(err instanceof ApiError ? err.message : 'Không thêm được giai đoạn.'); }
          finally { setStageSaving(false); }
        }}>
          <h2 className="font-semibold">Thêm giai đoạn</h2>
          <label className="block text-sm">Tên giai đoạn<input autoFocus required value={newStageName} onChange={(e) => setNewStageName(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>
          <label className="block text-sm">Xác suất mặc định (%)<input type="number" min={0} max={100} required value={newStageProbability} onChange={(e) => setNewStageProbability(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>
          {stageError && <p className="text-sm text-rose-700">{stageError}</p>}
          <div className="flex gap-2"><button disabled={stageSaving} className="rounded bg-[#714b67] px-3 py-2 text-sm text-white">Thêm</button>
            <button type="button" onClick={() => setNewStageOpen(false)} className="rounded border px-3 py-2 text-sm">Hủy</button></div>
        </form>
      </div>}
    </ProtectedShell>
  );
}
