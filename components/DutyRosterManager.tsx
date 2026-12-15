'use client';

import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  MapPin,
  Crown,
  Users,
  Plus,
  Trash2,
  BellRing,
  Search,
  UserPlus,
  X,
  ShieldAlert,
} from 'lucide-react';

export type DutyProfile = {
  id: string;
  full_name: string;
  district: string;
  phone: string;
  avatar_url?: string | null;
  role: 'member' | 'admin';
  is_banned: boolean;
  duty_status: 'on_duty' | 'free';
};

export type DutySquad = {
  id: string;
  location_name: string;
  shift_note: string | null;
  leader_id: string | null;
  created_at: string;
};

export type DutySquadMember = {
  squad_id: string;
  user_id: string;
  added_at: string;
};

function toBn(n: number | string) {
  const d = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(n).replace(/\d/g, (x) => d[Number(x)]);
}

// ১. সবার দেখার জন্য পাবলিক "ডিউটি চার্ট" ট্যাব (আগে জায়গার নাম -> তারপর লিডার -> তারপর টিম মেম্বার)
export function PublicDutyRosterTab({
  currentUserId,
  profiles,
  squads,
  squadMembers,
  onGoToAdmin,
  isAdmin,
}: {
  currentUserId: string;
  profiles: DutyProfile[];
  squads: DutySquad[];
  squadMembers: DutySquadMember[];
  onGoToAdmin?: () => void;
  isAdmin: boolean;
}) {
  const [searchQuery, setSearchQuery] = useState('');

  const mySquadIds = new Set<string>();
  squads.forEach((sq) => {
    if (sq.leader_id === currentUserId) mySquadIds.add(sq.id);
  });
  squadMembers.forEach((sm) => {
    if (sm.user_id === currentUserId) mySquadIds.add(sm.squad_id);
  });

  const filteredSquads = squads.filter((sq) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const leader = profiles.find((p) => p.id === sq.leader_id);
    const members = squadMembers
      .filter((sm) => sm.squad_id === sq.id)
      .map((sm) => profiles.find((p) => p.id === sm.user_id))
      .filter(Boolean);

    return (
      sq.location_name.toLowerCase().includes(q) ||
      (leader && leader.full_name.toLowerCase().includes(q)) ||
      members.some(
        (m) =>
          m &&
          (m.full_name.toLowerCase().includes(q) ||
            m.district.toLowerCase().includes(q))
      )
    );
  });

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-br from-[#0e1914] via-[#0b1310] to-[#1a1408] border border-amber-400/50 rounded-3xl p-5 shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-amber-300 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-400" />
              ইভেন্ট ডিউটি বণ্টন ও টিম চার্ট
            </h2>
            <p className="text-xs text-gray-300 mt-0.5">
              কোন জায়গায় কোন লিডারের অধীনে কারা ডিউটি করছেন তা সবার জন্য উন্মুক্ত
            </p>
          </div>

          {isAdmin && onGoToAdmin && (
            <button
              type="button"
              onClick={onGoToAdmin}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs"
            >
              + গ্রুপ ও ডিউটি পরিচালনা করুন
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="জায়গার নাম, লিডার বা সদস্যের নাম দিয়ে খুঁজুন..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-black/75 border border-amber-500/35 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm outline-none"
          />
        </div>
      </div>

      {filteredSquads.length === 0 ? (
        <div className="bg-[#0d1210] border border-zinc-800 rounded-2xl p-8 text-center text-xs sm:text-sm text-gray-400">
          বর্তমানে কোনো ডিউটি গ্রুপ নির্ধারিত নেই। অ্যাডমিন ডিউটি বণ্টন করলে এখানে দেখা যাবে।
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredSquads.map((sq) => {
            const leader = profiles.find((p) => p.id === sq.leader_id);
            const members = squadMembers
              .filter((sm) => sm.squad_id === sq.id && sm.user_id !== sq.leader_id)
              .map((sm) => profiles.find((p) => p.id === sm.user_id))
              .filter((p): p is DutyProfile => Boolean(p && !p.is_banned));

            const isMyDuty = mySquadIds.has(sq.id);

            return (
              <div
                key={sq.id}
                className={`rounded-2xl p-4 sm:p-5 border transition shadow-lg space-y-3.5 ${
                  isMyDuty
                    ? 'bg-gradient-to-br from-[#0e1e17] to-[#171308] border-emerald-400 shadow-emerald-500/15'
                    : 'bg-[#0d1210] border-amber-500/30'
                }`}
              >
                {/* ১. সবার আগে জায়গার নাম */}
                <div className="flex items-start justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[10px] font-extrabold">
                        ডিউটি স্থান
                      </span>
                      {isMyDuty && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-black text-[10px] font-black">
                          আপনার ডিউটি
                        </span>
                      )}
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white mt-1.5 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                      {sq.location_name}
                    </h3>
                    {sq.shift_note && (
                      <p className="text-xs text-emerald-300 mt-0.5">{sq.shift_note}</p>
                    )}
                  </div>

                  <span className="text-[11px] font-bold text-gray-400 bg-black/60 px-2.5 py-1 rounded-lg border border-zinc-800">
                    মোট {toBn((leader ? 1 : 0) + members.length)} জন
                  </span>
                </div>

                {/* ২. তারপর ওই জায়গার টিম লিডার */}
                <div className="bg-amber-500/10 border border-amber-400/40 rounded-xl p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-amber-400 text-black flex items-center justify-center font-black shrink-0">
                      <Crown className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-extrabold text-amber-300">
                        টিম লিডার
                      </p>
                      <p className="text-sm font-extrabold text-white">
                        {leader ? `${leader.full_name} (${leader.district})` : 'নির্ধারিত হয়নি'}
                      </p>
                    </div>
                  </div>
                  {leader?.duty_status === 'on_duty' && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 font-bold">
                      On Duty
                    </span>
                  )}
                </div>

                {/* ৩. তারপর টিম মেম্বারদের তালিকা */}
                <div>
                  <p className="text-xs font-extrabold text-emerald-300 mb-2 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    টিম সদস্যবৃন্দ ({toBn(members.length)} জন):
                  </p>
                  {members.length === 0 ? (
                    <p className="text-xs text-gray-500">কোনো সদস্য যুক্ত করা হয়নি।</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {members.map((m) => (
                        <span
                          key={m.id}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            m.id === currentUserId
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-extrabold'
                              : 'bg-black/65 border-zinc-800 text-gray-200'
                          }`}
                        >
                          {m.full_name} ({m.district})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ২. অ্যাডমিন প্যানেলের জন্য: ২০০ জন সদস্যের গ্রুপ তৈরি, লিডার ও মেম্বার বাছাই, পরে আসা সদস্য যোগ এবং মোবাইলে নোটিফিকেশন পাঠানো
export function AdminDutySquadBuilder({
  adminId,
  profiles,
  squads,
  squadMembers,
  onRefresh,
}: {
  adminId: string;
  profiles: DutyProfile[];
  squads: DutySquad[];
  squadMembers: DutySquadMember[];
  onRefresh: () => void;
}) {
  const activeMembers = profiles.filter((p) => !p.is_banned);

  const [locationName, setLocationName] = useState('');
  const [shiftNote, setShiftNote] = useState('');
  const [leaderId, setLeaderId] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberPickSearch, setMemberPickSearch] = useState('');
  const [creating, setCreating] = useState(false);

  const [lateMemberSelection, setLateMemberSelection] = useState<Record<string, string>>({});
  const [sendingNotifId, setSendingNotifId] = useState<string | null>(null);

  function togglePickMember(uid: string) {
    setSelectedMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  async function sendTargetedNotifications(
    squadId: string,
    locName: string,
    note: string | null,
    ldrId: string | null,
    memIds: string[]
  ) {
    const leaderObj = activeMembers.find((p) => p.id === ldrId);
    const leaderText = leaderObj ? `টিম লিডার: ${leaderObj.full_name}` : '';
    const uniqueRecipients = Array.from(
      new Set([...(ldrId ? [ldrId] : []), ...memIds])
    );

    if (uniqueRecipients.length === 0) return;

    const rows = uniqueRecipients.map((uid) => {
      const isLeader = uid === ldrId;
      return {
        user_id: uid,
        squad_id: squadId,
        title: isLeader
          ? `জরুরি ডিউটি (টিম লিডার): ${locName}`
          : `জরুরি ডিউটি নির্ধারণ: ${locName}`,
        body: isLeader
          ? `আপনাকে "${locName}" জায়গার টিম লিডার হিসেবে দায়িত্ব দেওয়া হয়েছে। ${
              note ? `(${note})` : ''
            }`
          : `আপনার ডিউটি এখন "${locName}" জায়গায় নির্ধারণ করা হয়েছে। ${leaderText} ${
              note ? `• ${note}` : ''
            }`,
      };
    });

    await supabase.from('duty_notifications').insert(rows);
  }

  async function handleCreateSquad(e: React.FormEvent) {
    e.preventDefault();
    if (!locationName.trim()) return;
    setCreating(true);

    const { data: newSquad, error } = await supabase
      .from('duty_squads')
      .insert({
        location_name: locationName.trim(),
        shift_note: shiftNote.trim() || null,
        leader_id: leaderId || null,
        created_by: adminId,
      })
      .select()
      .single();

    if (error || !newSquad) {
      alert('গ্রুপ তৈরি হয়নি: ' + (error?.message || 'ত্রুটি'));
      setCreating(false);
      return;
    }

    const memberIdsClean = selectedMemberIds.filter((id) => id !== leaderId);
    if (memberIdsClean.length > 0) {
      await supabase.from('duty_squad_members').insert(
        memberIdsClean.map((uid) => ({
          squad_id: newSquad.id,
          user_id: uid,
        }))
      );
    }

    await sendTargetedNotifications(
      newSquad.id,
      locationName.trim(),
      shiftNote.trim() || null,
      leaderId || null,
      memberIdsClean
    );

    setCreating(false);
    setLocationName('');
    setShiftNote('');
    setLeaderId('');
    setSelectedMemberIds([]);
    alert('ডিউটি গ্রুপ তৈরি হয়েছে এবং নির্ধারিত লিডার ও সদস্যদের মোবাইলে নোটিফিকেশন পাঠানো হয়েছে!');
    onRefresh();
  }

  async function handleAddLateMember(squad: DutySquad) {
    const uid = lateMemberSelection[squad.id];
    if (!uid) return;

    const { error } = await supabase.from('duty_squad_members').upsert({
      squad_id: squad.id,
      user_id: uid,
    });

    if (!error) {
      await sendTargetedNotifications(
        squad.id,
        squad.location_name,
        squad.shift_note,
        squad.leader_id,
        [uid]
      );
      setLateMemberSelection((prev) => ({ ...prev, [squad.id]: '' }));
      alert('সদস্যকে গ্রুপে যুক্ত করা হয়েছে এবং তার মোবাইলে ডিউটি নোটিফিকেশন পাঠানো হয়েছে!');
      onRefresh();
    }
  }

  async function handleRemoveSquadMember(squadId: string, uid: string) {
    await supabase
      .from('duty_squad_members')
      .delete()
      .eq('squad_id', squadId)
      .eq('user_id', uid);
    onRefresh();
  }

  async function handleResendSquadNotification(squad: DutySquad) {
    setSendingNotifId(squad.id);
    const memIds = squadMembers
      .filter((sm) => sm.squad_id === squad.id)
      .map((sm) => sm.user_id);

    await sendTargetedNotifications(
      squad.id,
      squad.location_name,
      squad.shift_note,
      squad.leader_id,
      memIds
    );
    setSendingNotifId(null);
    alert(`"${squad.location_name}" গ্রুপের লিডার ও সব সদস্যের মোবাইলে পুনরায় নোটিফিকেশন পাঠানো হয়েছে!`);
  }

  async function handleDeleteSquad(squadId: string) {
    if (!confirm('এই ডিউটি গ্রুপটি মুছে ফেলতে চান?')) return;
    await supabase.from('duty_squads').delete().eq('id', squadId);
    onRefresh();
  }

  const filteredPickList = activeMembers.filter((m) => {
    const q = memberPickSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.district.toLowerCase().includes(q) ||
      m.phone.includes(q)
    );
  });

  return (
    <div className="bg-[#0d1210] border border-emerald-500/40 rounded-2xl p-5 space-y-5">
      <div>
        <h3 className="text-base sm:text-lg font-extrabold text-emerald-300 flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-amber-400" />
          ইভেন্ট ডিউটি গ্রুপ বণ্টন ও মোবাইল নোটিফিকেশন
        </h3>
        <p className="text-xs text-gray-400 mt-0.5">
          জায়গার নাম, ১ জন লিডার ও সদস্য নির্বাচন করে সেভ করলেই শুধু তাদের মোবাইলে সরাসরি নোটিফিকেশন চলে যাবে।
        </p>
      </div>

      <form onSubmit={handleCreateSquad} className="bg-black/60 border border-amber-500/30 rounded-2xl p-4 space-y-3.5">
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-amber-300 font-bold mb-1">ডিউটির জায়গার নাম *</label>
            <input
              type="text"
              required
              placeholder="যেমন: ১ নং গেট / জামে মসজিদ / খাবার মাঠ"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="w-full bg-zinc-900 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-xs outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-amber-300 font-bold mb-1">টিম লিডার নির্বাচন করুন *</label>
            <select
              required
              value={leaderId}
              onChange={(e) => setLeaderId(e.target.value)}
              className="w-full bg-zinc-900 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-xs outline-none"
            >
              <option value="">লিডার বাছাই করুন...</option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.district}) {m.duty_status === 'on_duty' ? '• On Duty' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-emerald-300 font-bold mb-1">শিফট / সময় নোট (ঐচ্ছিক)</label>
            <input
              type="text"
              placeholder="যেমন: রাত ১০টা - ভোর ৪টা"
              value={shiftNote}
              onChange={(e) => setShiftNote(e.target.value)}
              className="w-full bg-zinc-900 border border-emerald-500/40 rounded-xl px-3.5 py-2.5 text-xs outline-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs text-emerald-300 font-bold">
              টিম সদস্য বাছাই করুন (নির্বাচিত: {toBn(selectedMemberIds.length)} জন)
            </label>
            <input
              type="text"
              placeholder="নাম বা জেলা লিখে ফিল্টার করুন..."
              value={memberPickSearch}
              onChange={(e) => setMemberPickSearch(e.target.value)}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs outline-none w-full sm:w-60"
            />
          </div>

          <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 p-2.5 bg-zinc-950 rounded-xl border border-zinc-800">
            {filteredPickList.map((m) => {
              const isLeader = m.id === leaderId;
              const checked = selectedMemberIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={isLeader}
                  onClick={() => togglePickMember(m.id)}
                  className={`px-3 py-2 rounded-lg text-left text-xs font-semibold border flex items-center justify-between transition ${
                    isLeader
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 cursor-not-allowed'
                      : checked
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-zinc-900/80 border-zinc-800 text-gray-300 hover:border-zinc-600'
                  }`}
                >
                  <span className="truncate">
                    {m.full_name} <span className="text-[10px] text-gray-400">({m.district})</span>
                  </span>
                  <span className="ml-1 shrink-0 font-bold">
                    {isLeader ? 'লিডার' : checked ? '✓' : '+'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={creating}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg"
        >
          <Plus className="w-4 h-4" />
          {creating ? 'সেভ ও নোটিফিকেশন পাঠানো হচ্ছে...' : 'গ্রুপ তৈরি করুন ও মোবাইলে নোটিফিকেশন পাঠান'}
        </button>
      </form>

      {squads.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-extrabold text-amber-300">
            চলমান ডিউটি গ্রুপসমূহ ({toBn(squads.length)}টি) — পরে আসা সদস্যদের এখানে যোগ করুন:
          </h4>

          <div className="space-y-3">
            {squads.map((sq) => {
              const leader = activeMembers.find((p) => p.id === sq.leader_id);
              const currentMemberIds = squadMembers
                .filter((sm) => sm.squad_id === sq.id)
                .map((sm) => sm.user_id);

              const members = currentMemberIds
                .filter((id) => id !== sq.leader_id)
                .map((id) => activeMembers.find((p) => p.id === id))
                .filter((p): p is DutyProfile => Boolean(p));

              const availableToAdd = activeMembers.filter(
                (m) => m.id !== sq.leader_id && !currentMemberIds.includes(m.id)
              );

              return (
                <div
                  key={sq.id}
                  className="bg-black/65 border border-zinc-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-amber-300">
                        📍 {sq.location_name}{' '}
                        {sq.shift_note && (
                          <span className="text-xs text-emerald-300 font-normal">({sq.shift_note})</span>
                        )}
                      </p>
                      <p className="text-xs text-gray-300 mt-0.5">
                        👑 লিডার: <b className="text-white">{leader?.full_name || 'নেই'}</b> • সদস্য:{' '}
                        {toBn(members.length)} জন
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={sendingNotifId === sq.id}
                        onClick={() => handleResendSquadNotification(sq)}
                        className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-bold flex items-center gap-1"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        {sendingNotifId === sq.id ? 'পাঠানো হচ্ছে...' : 'পুনরায় নোটিফিকেশন'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSquad(sq.id)}
                        className="p-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25"
                        title="গ্রুপ মুছে ফেলুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {members.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-gray-200"
                      >
                        {m.full_name} ({m.district})
                        <button
                          type="button"
                          onClick={() => handleRemoveSquadMember(sq.id, m.id)}
                          className="text-red-400 hover:text-red-300"
                          title="গ্রুপ থেকে সরান"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 flex flex-col sm:flex-row gap-2">
                    <select
                      value={lateMemberSelection[sq.id] || ''}
                      onChange={(e) =>
                        setLateMemberSelection((prev) => ({ ...prev, [sq.id]: e.target.value }))
                      }
                      className="flex-1 bg-zinc-900 border border-emerald-600/40 rounded-xl px-3 py-2 text-xs outline-none"
                    >
                      <option value="">পরে আসা সদস্যকে এই গ্রুপে যোগ করুন...</option>
                      {availableToAdd.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} ({m.district})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleAddLateMember(sq)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      যোগ করুন ও নোটিফিকেশন দিন
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}