'use client';

import React, { useMemo, useState } from 'react';
import {
  CreateCompanyUserSchema,
  type CompanyUserDto,
  type PermissionDto,
  type RoleDto,
  type SequenceDto,
} from '@erp/shared';
import {
  Check,
  Hash,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';

const ACTION_LABELS: Record<string, string> = {
  read: 'Xem',
  create: 'Tạo',
  write: 'Sửa',
  delete: 'Xóa',
};

interface RbacPanelProps {
  roles: RoleDto[];
  permissions: PermissionDto[];
  users: CompanyUserDto[];
  sequences: SequenceDto[];
  onReload: () => Promise<void>;
  onMessage: (msg: { type: 'success' | 'error'; text: string } | null) => void;
}

export function RbacPanel({
  roles,
  permissions,
  users,
  sequences,
  onReload,
  onMessage,
}: RbacPanelProps) {
  const [subTab, setSubTab] = useState<'roles' | 'users' | 'sequences'>(
    'roles',
  );
  const [selectedRoleId, setSelectedRoleId] = useState<string | 'new'>(
    roles[0]?.id ?? 'new',
  );
  const [roleName, setRoleName] = useState(roles[0]?.name ?? '');
  const [selectedPerms, setSelectedPerms] = useState<string[]>(
    roles[0]?.permissions ?? [],
  );
  const [permSearch, setPermSearch] = useState('');
  const [savingRole, setSavingRole] = useState(false);

  // Per-user role draft map
  const [userDrafts, setUserDrafts] = useState<Record<string, string[]>>({});
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  // Add user modal
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    roleIds: [] as string[],
  });
  const [newUserError, setNewUserError] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  const openAddUser = () => {
    setNewUserForm({ fullName: '', email: '', password: '', roleIds: [] });
    setNewUserError(null);
    setAddUserOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewUserError(null);
    const parsed = CreateCompanyUserSchema.safeParse(newUserForm);
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors)
        .flat()
        .find(Boolean);
      setNewUserError(firstErr || 'Thông tin người dùng không hợp lệ.');
      return;
    }
    setCreatingUser(true);
    try {
      const created = await apiFetch<CompanyUserDto>('/settings/users', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setAddUserOpen(false);
      await onReload();
      onMessage({
        type: 'success',
        text: `Đã tạo người dùng "${created.fullName}" (${created.email}).`,
      });
    } catch (err) {
      setNewUserError(
        err instanceof ApiError ? err.message : 'Tạo người dùng thất bại.',
      );
    } finally {
      setCreatingUser(false);
    }
  };

  const selectRole = (role: RoleDto) => {
    setSelectedRoleId(role.id);
    setRoleName(role.name);
    setSelectedPerms(role.permissions);
    onMessage(null);
  };

  const startNewRole = () => {
    setSelectedRoleId('new');
    setRoleName('');
    setSelectedPerms([]);
    onMessage(null);
  };

  const hasWildcard = selectedPerms.includes('*');
  const currentRole =
    selectedRoleId === 'new'
      ? null
      : roles.find((r) => r.id === selectedRoleId) ?? null;
  const isAdminRole = currentRole?.name.toLowerCase() === 'administrator';

  const groupedPermissions = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    const map = new Map<string, Map<string, PermissionDto[]>>();
    for (const p of permissions) {
      if (p.code === '*') continue;
      if (
        q &&
        !p.code.toLowerCase().includes(q) &&
        !p.moduleKey.toLowerCase().includes(q) &&
        !p.modelName.toLowerCase().includes(q)
      ) {
        continue;
      }
      if (!map.has(p.moduleKey)) map.set(p.moduleKey, new Map());
      const mod = map.get(p.moduleKey)!;
      if (!mod.has(p.modelName)) mod.set(p.modelName, []);
      mod.get(p.modelName)!.push(p);
    }
    return Array.from(map.entries()).map(([moduleKey, modelsMap]) => ({
      moduleKey,
      models: Array.from(modelsMap.entries()).map(([modelName, perms]) => ({
        modelName,
        perms,
      })),
    }));
  }, [permissions, permSearch]);

  const togglePerm = (code: string) => {
    if (hasWildcard) return;
    setSelectedPerms((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code],
    );
  };

  const toggleModulePerms = (moduleKey: string) => {
    if (hasWildcard) return;
    const modCodes = permissions
      .filter((p) => p.moduleKey === moduleKey && p.code !== '*')
      .map((p) => p.code);
    const allSelected = modCodes.every((c) => selectedPerms.includes(c));
    setSelectedPerms((prev) =>
      allSelected
        ? prev.filter((c) => !modCodes.includes(c))
        : Array.from(new Set([...prev, ...modCodes])),
    );
  };

  const handleSaveRole = async () => {
    const trimmed = roleName.trim();
    if (!trimmed) {
      onMessage({ type: 'error', text: 'Vui lòng nhập tên vai trò.' });
      return;
    }
    setSavingRole(true);
    onMessage(null);
    try {
      if (selectedRoleId === 'new') {
        const created = await apiFetch<RoleDto>('/settings/roles', {
          method: 'POST',
          body: JSON.stringify({
            name: trimmed,
            permissionCodes: selectedPerms,
          }),
        });
        await onReload();
        setSelectedRoleId(created.id);
        setRoleName(created.name);
        setSelectedPerms(created.permissions);
        onMessage({ type: 'success', text: `Đã tạo vai trò "${created.name}".` });
      } else {
        const updated = await apiFetch<RoleDto>(
          `/settings/roles/${selectedRoleId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              name: trimmed,
              permissionCodes: selectedPerms,
            }),
          },
        );
        await onReload();
        setRoleName(updated.name);
        setSelectedPerms(updated.permissions);
        onMessage({
          type: 'success',
          text: `Đã cập nhật vai trò "${updated.name}".`,
        });
      }
    } catch (err) {
      onMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Lưu vai trò thất bại.',
      });
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!currentRole || isAdminRole) return;
    if (
      !window.confirm(
        `Xóa vai trò "${currentRole.name}"? Các người dùng đang giữ vai trò này sẽ bị gỡ bỏ.`,
      )
    ) {
      return;
    }
    setSavingRole(true);
    onMessage(null);
    try {
      await apiFetch(`/settings/roles/${currentRole.id}`, { method: 'DELETE' });
      await onReload();
      const fallback = roles.find((r) => r.id !== currentRole.id);
      if (fallback) {
        selectRole(fallback);
      } else {
        startNewRole();
      }
      onMessage({ type: 'success', text: `Đã xóa vai trò "${currentRole.name}".` });
    } catch (err) {
      onMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Xóa vai trò thất bại.',
      });
    } finally {
      setSavingRole(false);
    }
  };

  const getUserRoleIds = (user: CompanyUserDto): string[] =>
    userDrafts[user.id] ?? user.roles.map((r) => r.id);

  const isUserDirty = (user: CompanyUserDto): boolean => {
    const draft = userDrafts[user.id];
    if (!draft) return false;
    const orig = [...user.roles.map((r) => r.id)].sort().join(',');
    return [...draft].sort().join(',') !== orig;
  };

  const adminRoleIds = useMemo(
    () =>
      roles
        .filter((r) => r.name.toLowerCase() === 'administrator')
        .map((r) => r.id),
    [roles],
  );

  const activeAdminCount = useMemo(
    () =>
      users.filter(
        (u) =>
          u.isActive && u.roles.some((r) => adminRoleIds.includes(r.id)),
      ).length,
    [users, adminRoleIds],
  );

  const setUserSingleRole = (user: CompanyUserDto, roleId: string) => {
    setUserDrafts((prev) => ({
      ...prev,
      [user.id]: roleId ? [roleId] : [],
    }));
  };

  const handleSaveUserRoles = async (user: CompanyUserDto) => {
    setSavingUserId(user.id);
    onMessage(null);
    try {
      await apiFetch<CompanyUserDto>(`/settings/users/${user.id}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roleIds: getUserRoleIds(user) }),
      });
      setUserDrafts((prev) => {
        const copy = { ...prev };
        delete copy[user.id];
        return copy;
      });
      await onReload();
      onMessage({
        type: 'success',
        text: `Đã cập nhật vai trò cho "${user.fullName}".`,
      });
    } catch (err) {
      onMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Cập nhật vai trò thất bại.',
      });
    } finally {
      setSavingUserId(null);
    }
  };

  return (
    <div className="mt-4 space-y-4">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setSubTab('roles')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
            subTab === 'roles'
              ? 'bg-[#714b67] text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Shield className="h-3.5 w-3.5" /> Vai trò RBAC ({roles.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
            subTab === 'users'
              ? 'bg-[#714b67] text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="h-3.5 w-3.5" /> Người dùng & Gán vai trò (
          {users.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('sequences')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
            subTab === 'sequences'
              ? 'bg-[#714b67] text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Hash className="h-3.5 w-3.5" /> Bộ đếm chứng từ ({sequences.length})
        </button>
      </div>

      {/* Sub-tab 1: Roles & Permission Matrix */}
      {subTab === 'roles' && (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          {/* Role list */}
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <button
              type="button"
              onClick={startNewRole}
              className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#714b67] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5e3d56]"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm vai trò
            </button>
            <ul className="space-y-1.5">
              {roles.map((r) => {
                const active = selectedRoleId === r.id;
                const wildcard = r.permissions.includes('*');
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => selectRole(r)}
                      className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                        active
                          ? 'border-[#714b67] bg-[#714b67]/5'
                          : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900">
                        {r.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {wildcard
                          ? 'Toàn quyền hệ thống (*)'
                          : `${r.permissions.length} quyền`}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Role editor */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  {selectedRoleId === 'new' ? 'Tên vai trò mới' : 'Tên vai trò'}
                </label>
                <input
                  value={roleName}
                  disabled={isAdminRole}
                  onChange={(e) => setRoleName(e.target.value)}
                  placeholder="vd: Nhân viên kinh doanh"
                  className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-100"
                />
              </div>
              <div className="flex items-center gap-2">
                {currentRole && !isAdminRole && (
                  <button
                    type="button"
                    disabled={savingRole}
                    onClick={() => void handleDeleteRole()}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Xóa
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingRole}
                  onClick={() => void handleSaveRole()}
                  className="inline-flex items-center gap-1 rounded-md bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />{' '}
                  {savingRole ? 'Đang lưu...' : 'Lưu vai trò'}
                </button>
              </div>
            </div>

            {/* Wildcard option & search */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={hasWildcard}
                  disabled={isAdminRole}
                  onChange={(e) =>
                    setSelectedPerms(e.target.checked ? ['*'] : [])
                  }
                  className="rounded border-slate-300 text-[#714b67]"
                />
                Toàn quyền hệ thống (<code>*</code>)
              </label>

              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="Tìm quyền theo module..."
                  className="rounded-md border border-slate-300 py-1 pl-8 pr-3 text-xs"
                />
              </div>
            </div>

            {hasWildcard ? (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                Vai trò này đang có <strong>toàn quyền (*)</strong> trên mọi
                module và thao tác trong công ty.
              </div>
            ) : (
              <div className="mt-4 max-h-[460px] space-y-3 overflow-y-auto pr-1">
                {groupedPermissions.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Không tìm thấy quyền phù hợp.
                  </p>
                ) : (
                  groupedPermissions.map(({ moduleKey, models }) => {
                    const modCodes = models.flatMap((m) =>
                      m.perms.map((p) => p.code),
                    );
                    const selectedCount = modCodes.filter((c) =>
                      selectedPerms.includes(c),
                    ).length;
                    const allChecked =
                      modCodes.length > 0 && selectedCount === modCodes.length;
                    return (
                      <div
                        key={moduleKey}
                        className="rounded-lg border border-slate-200"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wide text-slate-800">
                              {moduleKey}
                            </span>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              {selectedCount}/{modCodes.length}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleModulePerms(moduleKey)}
                            className="text-[11px] font-semibold text-[#714b67] hover:underline"
                          >
                            {allChecked ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                          </button>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {models.map(({ modelName, perms }) => (
                            <div
                              key={modelName}
                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <span className="font-mono text-[11px] text-slate-700">
                                {modelName}
                              </span>
                              <div className="flex flex-wrap gap-3">
                                {perms.map((p) => (
                                  <label
                                    key={p.id}
                                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selectedPerms.includes(p.code)}
                                      onChange={() => togglePerm(p.code)}
                                      className="rounded border-slate-300 text-[#714b67]"
                                    />
                                    {ACTION_LABELS[p.action] ?? p.action}
                                  </label>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Users & role assignments */}
      {subTab === 'users' && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Người dùng trong công ty
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Chọn vai trò cho từng tài khoản từ ô chọn rồi nhấn Lưu. Hệ thống
                luôn giữ tối thiểu 1 Administrator.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddUser}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#714b67] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56]"
            >
              <UserPlus className="h-3.5 w-3.5" /> Thêm người dùng
            </button>
          </div>
          {users.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Chưa có người dùng nào trong công ty.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {users.map((u) => {
                const roleIds = getUserRoleIds(u);
                const dirty = isUserDirty(u);
                return (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-[200px] items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#714b67] text-xs font-semibold text-white">
                        {u.fullName.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          {u.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {u.email}
                          {!u.isActive && ' · Đã khóa'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const isLastAdmin =
                          u.isActive &&
                          u.roles.some((r) => adminRoleIds.includes(r.id)) &&
                          activeAdminCount <= 1;
                        return (
                          <>
                            <select
                              value={roleIds[0] ?? ''}
                              disabled={isLastAdmin}
                              onChange={(e) =>
                                setUserSingleRole(u, e.target.value)
                              }
                              title={
                                isLastAdmin
                                  ? 'Không thể gỡ vai trò của Administrator duy nhất'
                                  : undefined
                              }
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                            >
                              <option value="">-- Chưa gán vai trò --</option>
                              {roles.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                            {isLastAdmin && (
                              <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                                Admin duy nhất
                              </span>
                            )}
                          </>
                        );
                      })()}
                      {dirty && (
                        <button
                          type="button"
                          disabled={savingUserId === u.id}
                          onClick={() => void handleSaveUserRoles(u)}
                          className="rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {savingUserId === u.id ? 'Đang lưu...' : 'Lưu'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 3: Sequences */}
      {subTab === 'sequences' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Bộ đếm chứng từ (ir_sequences)
          </h2>
          <ul className="space-y-2 text-xs">
            {sequences.map((s) => (
              <li
                key={s.id}
                className="flex justify-between rounded border border-slate-100 px-3 py-2.5"
              >
                <div>
                  <div className="font-semibold text-slate-900">{s.name}</div>
                  <div className="text-slate-500">{s.prefix}</div>
                </div>
                <span className="font-mono font-semibold text-[#714b67]">
                  Next: {s.nextNumber}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Modal: Thêm người dùng */}
      {addUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => void handleCreateUser(e)}
            className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Thêm người dùng mới
              </h3>
              <button
                type="button"
                onClick={() => setAddUserOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Họ tên *
              </label>
              <input
                autoFocus
                required
                value={newUserForm.fullName}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, fullName: e.target.value }))
                }
                placeholder="vd: Nguyễn Văn A"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Email đăng nhập *
              </label>
              <input
                type="email"
                required
                value={newUserForm.email}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, email: e.target.value }))
                }
                placeholder="vd: nguyenvana@company.com"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Mật khẩu * (tối thiểu 6 ký tự)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newUserForm.password}
                onChange={(e) =>
                  setNewUserForm((f) => ({ ...f, password: e.target.value }))
                }
                placeholder="••••••"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            {roles.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Vai trò ban đầu
                </label>
                <select
                  value={newUserForm.roleIds[0] ?? ''}
                  onChange={(e) =>
                    setNewUserForm((f) => ({
                      ...f,
                      roleIds: e.target.value ? [e.target.value] : [],
                    }))
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="">-- Chưa gán vai trò --</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {newUserError && (
              <p className="text-xs font-medium text-rose-600">
                {newUserError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddUserOpen(false)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creatingUser}
                className="rounded-md bg-[#714b67] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5e3d56] disabled:opacity-50"
              >
                {creatingUser ? 'Đang tạo...' : 'Tạo người dùng'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
