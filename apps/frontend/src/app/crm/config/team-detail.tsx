import { useEffect, useState } from 'react';
import { Copy, Star, X, Plus } from 'lucide-react';
import type { CrmAssigneeDto, CrmLeadDto, CrmTeamDto } from '@erp/shared';
import { ChatterPanel } from '@/components/views/chatter-panel';
import { apiFetch, ApiError } from '@/lib/api-client';

export function TeamDetail({team, people, back, create, saved}: {
  team: CrmTeamDto;
  people: CrmAssigneeDto[];
  back: () => void;
  create: () => void;
  saved: (team: CrmTeamDto) => void;
}) {
  const [name,setName] = useState(team.name);
  const [leader,setLeader] = useState(team.leaderId || '');
  const [alias,setAlias] = useState(team.emailAlias || '');
  const [policy,setPolicy] = useState(team.emailPolicy || 'everyone');
  const [ids,setIds] = useState(team.memberIds || []);
  const [adding,setAdding] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [leads,setLeads] = useState<CrmLeadDto[]>();
  const [show,setShow] = useState(false);
  const [revision,refresh] = useState(0);
  const members = Array.from(new Set([leader,...ids].filter(Boolean)));
  useEffect(() => {
    apiFetch<CrmLeadDto[]>('/crm/leads').then(rows =>
      setLeads(rows.filter(row => row.teamId === team.id && row.type === 'opportunity'))
    ).catch(() => setNotice('Không tải được cơ hội.'));
  },[team.id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    try {
      const updated = await apiFetch<CrmTeamDto>('/crm/teams/' + team.id, {
        method:'PATCH', body:JSON.stringify({name:name.trim(), leaderId:leader || null,
          emailAlias:alias.trim() || null, emailPolicy:policy, memberIds:members})
      });
      saved(updated);
      setIds(updated.memberIds || []);
      refresh(n => n + 1);
      setNotice('Đã lưu bộ phận.');
    } catch(err) {
      setNotice(err instanceof ApiError ? err.message : 'Không lưu được bộ phận.');
    } finally { setBusy(false); }
  }

  const field = 'min-w-0 w-full border-b bg-transparent py-1 outline-teal-600';
  return <div className="p-4 text-sm text-slate-800">
    <header className="mb-4 flex flex-wrap items-center gap-3">
      <button className="rounded border border-[#714b67] px-3 py-2 text-[#714b67]" onClick={create}>Mới</button>
      <div className="min-w-0 flex-1"><button onClick={back} className="text-teal-700 hover:underline">Bộ phận phụ trách</button>
        <div className="truncate font-semibold">{team.name}</div></div>
      <button aria-expanded={show} onClick={() => setShow(!show)} className="flex items-center gap-2 rounded border bg-white px-3 py-2">
        <Star size={18}/> Cơ hội ({leads?.length ?? '…'})
      </button>
      <button disabled={busy || !name.trim()} form="team-detail" className="rounded bg-[#714b67] px-4 py-2 text-white disabled:opacity-50">Lưu</button>
    </header>
    {notice && <p role="status" className="mb-3">{notice}</p>}
    {show && <div className="mb-4 divide-y border bg-white px-4">
      {leads?.length ? leads.map(l => <p key={l.id} className="py-2">{l.name}</p>) :
        <p className="py-2">{leads ? 'Chưa có cơ hội.' : 'Chưa có dữ liệu.'}</p>}
    </div>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <form id="team-detail" onSubmit={save} onChange={() => setNotice('')} className="min-w-0 rounded-md border bg-white p-5 md:p-7">
        <label className="block max-w-3xl font-semibold">Bộ phận phụ trách
          <input required className="mt-1 w-full border-b border-teal-600 py-1 text-3xl font-normal" value={name} onChange={e=>setName(e.target.value)}/>
        </label>
        <h2 className="mb-5 mt-10 max-w-xl border-b pb-1 text-xs font-bold uppercase text-slate-500">Chi tiết bộ phận</h2>
        <div className="grid max-w-xl items-center gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <label htmlFor="leader">Trưởng nhóm</label>
          <select className={field} id="leader" value={leader} onChange={e=>setLeader(e.target.value)}>
            <option value="">Chưa phân công</option>
            {people.map(u=><option key={u.id} value={u.id}>{u.fullName}</option>)}
          </select>
          <label htmlFor="alias">Bí danh email</label>
          <div className="flex min-w-0 gap-2">
            <input id="alias" type="email" className={field} value={alias} onChange={e=>setAlias(e.target.value)}/>
            <button type="button" title="Sao chép email" disabled={!alias} className="text-teal-700 disabled:opacity-40"
              onClick={async()=>{try {await navigator.clipboard.writeText(alias);setNotice('Đã sao chép email.');} catch {setNotice('Không sao chép được email.');}}}><Copy size={16}/></button>
          </div>
          <label htmlFor="policy">Chấp nhận email từ</label>
          <select id="policy" className={field} value={policy} onChange={e=>setPolicy(e.target.value)}>
            <option value="everyone">Mọi người</option><option value="internal">Người dùng nội bộ</option><option value="members">Thành viên bộ phận</option>
          </select>
        </div>
        <div className="mb-4 mt-8 border-b"><h2 className="inline-block rounded-t border-x border-t-4 border-t-[#714b67] px-4 py-2 text-[#714b67]">Thành viên</h2></div>
        <div className="grid gap-2 md:grid-cols-2">
          {members.map(id=>{
            const u=people.find(p=>p.id===id);
            return <div key={id} className="flex min-w-0 items-center gap-3 rounded-md border p-3">
              <span className="grid size-12 shrink-0 place-items-center rounded bg-slate-600 text-xl text-white">{u?.fullName[0] || '?'}</span>
              <div className="min-w-0 flex-1 break-words"><strong>{u?.fullName || 'Không còn hoạt động'}</strong><p>{u?.email}</p></div>
              {id!==leader && <button type="button" title="Gỡ thành viên" onClick={()=>setIds(ids.filter(x=>x!==id))}><X size={16}/></button>}
            </div>;
          })}
          {adding ? <select autoFocus aria-label="Thêm thành viên" className="min-w-0 rounded border p-3" value=""
            onBlur={()=>setAdding(false)} onChange={e=>{if(e.target.value)setIds([...ids,e.target.value]);setAdding(false);}}>
            <option value="">Chọn thành viên</option>
            {people.filter(u=>!members.includes(u.id)).map(u=><option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>)}
          </select> : <button type="button" onClick={()=>setAdding(true)} className="flex min-h-16 items-center justify-center gap-1 rounded-md border text-teal-700 hover:bg-teal-50"><Plus size={16}/>Thêm thành viên</button>}
        </div>
      </form>
      <aside className="min-w-0"><ChatterPanel key={revision} resModel="crm.team" resId={team.id}/></aside>
    </div>
  </div>;
}
