'use client';

import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { MapPin, Plus, Trash2, Users, Navigation, Radio, CheckCircle } from 'lucide-react';

export type Landmark = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radius_meters: number;
};

export type MemberLocation = {
  user_id: string;
  lat: number;
  lng: number;
  source: 'live_gps' | 'team_checkin';
  assigned_landmark_name: string | null;
  updated_at: string;
};

type ProfileLite = {
  id: string;
  full_name: string;
  district: string;
  role: 'member' | 'admin';
  is_banned: boolean;
  duty_status: 'on_duty' | 'free';
};

// বিশ্ব জাকের মঞ্জিল, আটরশি কেন্দ্রবিন্দু
const ATROSHI_CENTER: [number, number] = [23.5168, 90.0245];

export function calcMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function toBn(n: number | string) {
  const d = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(n).replace(/\d/g, (x) => d[Number(x)]);
}

// স্থাপনা সাপেক্ষে বাংলা অবস্থান বের করা
export function describeRelativePosition(lat: number, lng: number, landmarks: Landmark[]) {
  if (!landmarks || landmarks.length === 0) return 'দরবার শরিফ এলাকায়';
  let nearest = landmarks[0];
  let minDist = calcMeters(lat, lng, nearest.lat, nearest.lng);

  for (const lm of landmarks) {
    const dist = calcMeters(lat, lng, lm.lat, lm.lng);
    if (dist < minDist) {
      minDist = dist;
      nearest = lm;
    }
  }

  const rounded = Math.round(minDist);
  if (rounded <= nearest.radius_meters) {
    return `ঠিক "${nearest.name}" এলাকায় আছেন`;
  }
  return `"${nearest.name}" থেকে প্রায় ${toBn(rounded)} মিটার দূরে`;
}

export default function DarbarSatelliteMap({
  currentUser,
  profiles,
  landmarks,
  locations,
  onRefresh,
}: {
  currentUser: ProfileLite;
  profiles: ProfileLite[];
  landmarks: Landmark[];
  locations: MemberLocation[];
  onRefresh: () => void;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const layersRef = useRef<any>(null);

  // Admin Pinning State
  const [pinMode, setPinMode] = useState(false);
  const [clickedLatLng, setClickedLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [newLandmarkName, setNewLandmarkName] = useState('');
  const [newLandmarkRadius, setNewLandmarkRadius] = useState(30);
  const [savingPin, setSavingPin] = useState(false);

  // Offline Member Team Check-in State
  const [offlineMemberId, setOfflineMemberId] = useState('');
  const [selectedLandmarkId, setSelectedLandmarkId] = useState('');
  const [teamCheckinMsg, setTeamCheckinMsg] = useState('');

  // Initialize Leaflet Satellite Map (Low-MB bounded tiles)
  useEffect(() => {
    let isMounted = true;

    async function initMap() {
      if (!mapContainerRef.current || mapInstanceRef.current) return;
      const L = (await import('leaflet')).default;
      if (!isMounted || !mapContainerRef.current) return;

      // আটরশি দরবার শরিফের চারপাশের সীমাবদ্ধ বাউন্ডস (অযথা দূরের ম্যাপ লোড হয়ে MB নষ্ট হবে না)
      const bounds = L.latLngBounds(
        [23.505, 90.012],
        [23.528, 90.038]
      );

      const map = L.map(mapContainerRef.current, {
        center: ATROSHI_CENTER,
        zoom: 17,
        minZoom: 15,
        maxZoom: 19,
        maxBounds: bounds,
        maxBoundsViscosity: 1.0,
      });

      // Esri World Imagery (০ টাকায় ফ্রি স্যাটেলাইট ভিউ)
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Esri Satellite • DSF Connect',
          maxZoom: 19,
        }
      ).addTo(map);

      const layerGroup = L.layerGroup().addTo(map);
      layersRef.current = layerGroup;
      mapInstanceRef.current = map;

      map.on('click', (e: any) => {
        setClickedLatLng({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) });
      });
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Draw Landmarks & Live Member Dots whenever data updates
  useEffect(() => {
    async function renderMarkers() {
      if (!mapInstanceRef.current || !layersRef.current) return;
      const L = (await import('leaflet')).default;
      const group = layersRef.current;
      group.clearLayers();

      // ১. দরবার স্থাপনাগুলো (হরিণ শালা, জামে মসজিদ, খাবার মাঠ ইত্যাদি) আঁকা
      landmarks.forEach((lm) => {
        L.circle([lm.lat, lm.lng], {
          radius: lm.radius_meters,
          color: '#fbbf24',
          weight: 1.5,
          fillColor: '#f59e0b',
          fillOpacity: 0.15,
        }).addTo(group);

        const labelIcon = L.divIcon({
          className: 'dsf-landmark-label',
          html: `<div style="background:rgba(0,0,0,0.82);color:#fde047;border:1px solid #f59e0b;padding:2px 6px;border-radius:6px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.6);">${lm.name}</div>`,
          iconSize: [120, 24],
          iconAnchor: [60, 12],
        });

        L.marker([lm.lat, lm.lng], { icon: labelIcon })
          .bindPopup(`<b>${lm.name}</b><br/>ব্যাসার্ধ: ${toBn(lm.radius_meters)} মিটার`)
          .addTo(group);
      });

      // ২. On Duty মেম্বারদের লাইভ ডট আঁকা
      locations.forEach((loc) => {
        const member = profiles.find((p) => p.id === loc.user_id);
        if (!member || member.is_banned || member.duty_status !== 'on_duty') return;

        const isOfflineTeam = loc.source === 'team_checkin';
        const dotColor = isOfflineTeam ? '#38bdf8' : '#10b981';

        const memberIcon = L.divIcon({
          className: 'dsf-member-dot',
          html: `<div style="display:flex;flex-direction:column;align-items:center;">
            <div style="width:14px;height:14px;border-radius:9999px;background:${dotColor};border:2.5px solid #ffffff;box-shadow:0 0 10px ${dotColor};"></div>
            <span style="margin-top:2px;background:#064e3b;color:#ffffff;padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:700;white-space:nowrap;border:1px solid ${dotColor};">${member.full_name}</span>
          </div>`,
          iconSize: [90, 34],
          iconAnchor: [45, 7],
        });

        const relText =
          isOfflineTeam && loc.assigned_landmark_name
            ? `"${loc.assigned_landmark_name}" পয়েন্টে (টিম চেক-ইন)`
            : describeRelativePosition(loc.lat, loc.lng, landmarks);

        L.marker([loc.lat, loc.lng], { icon: memberIcon })
          .bindPopup(
            `<b>${member.full_name}</b> (${member.district})<br/>অবস্থান: ${relText}<br/><small>আপডেট: ${new Date(
              loc.updated_at
            ).toLocaleTimeString('bn-BD')}</small>`
          )
          .addTo(group);
      });

      // ৩. অ্যাডমিন নতুন পয়েন্ট ক্লিক করলে অস্থায়ী পিন দেখানো
      if (pinMode && clickedLatLng) {
        const tempIcon = L.divIcon({
          className: 'dsf-temp-pin',
          html: `<div style="width:18px;height:18px;border-radius:9999px;background:#ef4444;border:3px solid #fff;box-shadow:0 0 12px #ef4444;"></div>`,
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        L.marker([clickedLatLng.lat, clickedLatLng.lng], { icon: tempIcon }).addTo(group);
      }
    }

    renderMarkers();
  }, [landmarks, locations, profiles, pinMode, clickedLatLng]);

  async function saveNewLandmark(e: React.FormEvent) {
    e.preventDefault();
    if (!clickedLatLng || !newLandmarkName.trim()) return;
    setSavingPin(true);
    const { error } = await supabase.from('darbar_landmarks').insert({
      name: newLandmarkName.trim(),
      lat: clickedLatLng.lat,
      lng: clickedLatLng.lng,
      radius_meters: newLandmarkRadius,
      created_by: currentUser.id,
    });
    setSavingPin(false);
    if (!error) {
      setNewLandmarkName('');
      setClickedLatLng(null);
      setPinMode(false);
      onRefresh();
    } else {
      alert('সেভ হয়নি: ' + error.message);
    }
  }

  async function deleteLandmark(id: string) {
    if (!confirm('এই স্থাপনাটি ম্যাপ থেকে মুছে ফেলতে চান?')) return;
    await supabase.from('darbar_landmarks').delete().eq('id', id);
    onRefresh();
  }

  // MB বিহীন অফলাইন মেম্বারের জন্য টিম লিডার চেক-ইন
  async function handleTeamCheckin(e: React.FormEvent) {
    e.preventDefault();
    setTeamCheckinMsg('');
    const lm = landmarks.find((l) => l.id === selectedLandmarkId);
    if (!offlineMemberId || !lm) return;

    // ওই মেম্বারকে On Duty করা ও তার অবস্থান ওই স্থাপনায় সেট করা
    await supabase
      .from('profiles')
      .update({ duty_status: 'on_duty', duty_started_at: new Date().toISOString() })
      .eq('id', offlineMemberId);

    const { error } = await supabase.from('member_locations').upsert({
      user_id: offlineMemberId,
      lat: lm.lat,
      lng: lm.lng,
      source: 'team_checkin',
      assigned_landmark_name: lm.name,
      updated_at: new Date().toISOString(),
    });

    if (!error) {
      setTeamCheckinMsg(`সফল! ওই মেম্বারের অবস্থান এখন ম্যাপে "${lm.name}" পয়েন্টে দেখাচ্ছে।`);
      setOfflineMemberId('');
      onRefresh();
    }
  }

  const onDutyLocations = locations.filter((loc) => {
    const m = profiles.find((p) => p.id === loc.user_id);
    return m && !m.is_banned && m.duty_status === 'on_duty';
  });

  const activeMembers = profiles.filter((p) => !p.is_banned);

  return (
    <div className="space-y-5">
      {/* Map Header & Admin Pin Toggle */}
      <div className="bg-[#0d1210] border border-amber-500/40 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-300 flex items-center gap-2">
              <Navigation className="w-5 h-5 text-emerald-400" />
              বিশ্ব জাকের মঞ্জিল • লাইভ স্যাটেলাইট রাডার
            </h2>
            <p className="text-[11px] text-gray-400">
              MB সাশ্রয়ী মোড চালু • স্থির থাকলে ডেটা কাটে না, ১৫ মিটার নড়লে আপডেট হয়
            </p>
          </div>

          {currentUser.role === 'admin' && (
            <button
              onClick={() => {
                setPinMode(!pinMode);
                setClickedLatLng(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border ${
                pinMode
                  ? 'bg-red-600 border-red-400 text-white'
                  : 'bg-amber-400 text-black border-amber-300'
              }`}
            >
              <Plus className="w-4 h-4" />
              {pinMode ? 'পিন মোড বন্ধ করুন' : 'ম্যাপে স্থাপনা যোগ করুন'}
            </button>
          )}
        </div>

        {/* Admin Interactive Map Pinning Form */}
        {currentUser.role === 'admin' && pinMode && (
          <div className="bg-amber-950/30 border border-amber-400/50 rounded-xl p-3.5 space-y-3">
            <p className="text-xs text-amber-200 font-semibold">
              ১. নিচের স্যাটেলাইট ম্যাপ জুম করে যেকোনো বিল্ডিং বা মাঠের ওপর ক্লিক/টাচ করুন (যেমন: হরিণ শালা, তরকারি পাকশালা, খড়ি গ্রুপ, খাবার মাঠ, লাইব্রেরি, ভিআইপি রুম)।
            </p>
            {clickedLatLng ? (
              <form onSubmit={saveNewLandmark} className="grid sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="স্থাপনার নাম লিখুন (যেমন: হরিণ শালা)"
                  value={newLandmarkName}
                  onChange={(e) => setNewLandmarkName(e.target.value)}
                  className="bg-black/80 border border-amber-500/50 rounded-xl px-3 py-2 text-xs outline-none"
                />
                <select
                  value={newLandmarkRadius}
                  onChange={(e) => setNewLandmarkRadius(Number(e.target.value))}
                  className="bg-black/80 border border-amber-500/50 rounded-xl px-3 py-2 text-xs outline-none"
                >
                  <option value={20}>ছোট রুম/গেট (২০ মিটার)</option>
                  <option value={35}>মাঝারি ভবন (৩৫ মিটার)</option>
                  <option value={65}>বড় মাঠ/এলাকা (৬৫ মিটার)</option>
                </select>
                <button
                  type="submit"
                  disabled={savingPin}
                  className="bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl py-2"
                >
                  {savingPin ? 'সেভ হচ্ছে...' : 'ম্যাপে স্থায়ীভাবে সেভ করুন'}
                </button>
              </form>
            ) : (
              <p className="text-[11px] text-emerald-300 animate-pulse">
                এখন ম্যাপের ওপর যেকোনো জায়গায় ক্লিক করুন...
              </p>
            )}
          </div>
        )}

        {/* Satellite Map Container */}
        <div
          ref={mapContainerRef}
          className="w-full h-[380px] sm:h-[440px] rounded-2xl overflow-hidden border border-emerald-600/40 z-10"
        />

        <div className="flex flex-wrap items-center gap-4 text-[11px] text-gray-300 pt-1">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block border border-white" />
            লাইভ GPS মেম্বার
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-sky-400 inline-block border border-white" />
            টিম চেক-ইন (MB ছাড়া মেম্বার)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-amber-400/40 border border-amber-400 inline-block" />
            দরবার স্থাপনা সীমানা
          </span>
        </div>
      </div>

      {/* Live Relative Position List (Object সাপেক্ষে কে কোথায় আছে) */}
      <div className="bg-[#0d1210] border border-emerald-500/30 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm sm:text-base font-extrabold text-emerald-300 flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
          স্থাপনা সাপেক্ষে অন-ডিউটি মেম্বারদের অবস্থান ({toBn(onDutyLocations.length)} জন)
        </h3>
        {onDutyLocations.length === 0 ? (
          <p className="text-xs text-gray-400">
            বর্তমানে কোনো অন-ডিউটি মেম্বারের লোকেশন পাওয়া যায়নি। ওপরে "ডিউটি শুরু করুন" চাপলে লোকেশন দেখা যাবে।
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {onDutyLocations.map((loc) => {
              const member = profiles.find((p) => p.id === loc.user_id);
              if (!member) return null;
              const statusText =
                loc.source === 'team_checkin' && loc.assigned_landmark_name
                  ? `"${loc.assigned_landmark_name}" পয়েন্টে ডিউটিতে আছেন`
                  : describeRelativePosition(loc.lat, loc.lng, landmarks);

              return (
                <div
                  key={loc.user_id}
                  className="bg-black/60 border border-emerald-700/40 rounded-xl p-3.5 flex items-start justify-between gap-2"
                >
                  <div>
                    <p className="font-bold text-sm text-white">{member.full_name}</p>
                    <p className="text-xs text-amber-300 font-semibold mt-0.5">{statusText}</p>
                    <p className="text-[10px] text-gray-400 mt-1">
                      জেলা: {member.district} • আপডেট:{' '}
                      {new Date(loc.updated_at).toLocaleTimeString('bn-BD', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      loc.source === 'team_checkin'
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    }`}
                  >
                    {loc.source === 'team_checkin' ? 'টিম চেক-ইন' : 'লাইভ GPS'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Offline Member Team Check-in (যাদের ফোনে MB নেই তাদের জন্য) */}
      <div className="bg-[#0d1210] border border-sky-500/30 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm sm:text-base font-extrabold text-sky-300 flex items-center gap-2">
          <Users className="w-4 h-4" />
          টিম লিডার চেক-ইন (যাদের ফোনে MB নেই তাদের অবস্থান দিন)
        </h3>
        <p className="text-xs text-gray-400">
          আপনার টিমের যে ভাইয়ের ফোনে ইন্টারনেট নেই, তিনি কোন স্থাপনায় ডিউটি করছেন তা এখান থেকে সিলেক্ট করে দিলে ম্যাপে তার অবস্থান দেখা যাবে:
        </p>
        <form onSubmit={handleTeamCheckin} className="grid sm:grid-cols-3 gap-2.5">
          <select
            required
            value={offlineMemberId}
            onChange={(e) => setOfflineMemberId(e.target.value)}
            className="bg-black/80 border border-sky-500/40 rounded-xl px-3 py-2.5 text-xs outline-none"
          >
            <option value="">মেম্বার বাছাই করুন...</option>
            {activeMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} ({m.district})
              </option>
            ))}
          </select>

          <select
            required
            value={selectedLandmarkId}
            onChange={(e) => setSelectedLandmarkId(e.target.value)}
            className="bg-black/80 border border-sky-500/40 rounded-xl px-3 py-2.5 text-xs outline-none"
          >
            <option value="">বর্তমান স্থাপনা বাছাই করুন...</option>
            {landmarks.map((lm) => (
              <option key={lm.id} value={lm.id}>
                {lm.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="bg-sky-500 hover:bg-sky-400 text-black font-extrabold text-xs rounded-xl py-2.5 flex items-center justify-center gap-1"
          >
            <CheckCircle className="w-4 h-4" />
            অবস্থান আপডেট করুন
          </button>
        </form>
        {teamCheckinMsg && (
          <p className="text-xs text-emerald-300 font-semibold">{teamCheckinMsg}</p>
        )}
      </div>

      {/* Admin Saved Landmarks List */}
      {currentUser.role === 'admin' && landmarks.length > 0 && (
        <div className="bg-[#0d1210] border border-amber-500/30 rounded-2xl p-5 space-y-2">
          <h4 className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
            <MapPin className="w-4 h-4" />
            ম্যাপে যুক্ত করা স্থাপনাসমূহ ({toBn(landmarks.length)}টি)
          </h4>
          <div className="grid sm:grid-cols-2 gap-2 pt-1">
            {landmarks.map((lm) => (
              <div
                key={lm.id}
                className="flex items-center justify-between bg-black/50 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
              >
                <span>
                  <b className="text-white">{lm.name}</b>{' '}
                  <span className="text-gray-400">({toBn(lm.radius_meters)} মি.)</span>
                </span>
                <button
                  onClick={() => deleteLandmark(lm.id)}
                  className="text-red-400 hover:text-red-300 p-1"
                  title="মুছে ফেলুন"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}