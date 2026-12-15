'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { supabase } from '@/lib/supabase';
import {
  MapPin,
  Plus,
  Trash2,
  Users,
  Navigation,
  Radio,
  CheckCircle,
  Compass,
  Layers,
  Pencil,
  Eye,
  EyeOff,
} from 'lucide-react';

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

type ProjectedLandmark = Landmark & {
  x: number;
  y: number;
  visible: boolean;
};

type ProjectedMember = {
  user_id: string;
  full_name: string;
  district: string;
  x: number;
  y: number;
  visible: boolean;
  isOfflineTeam: boolean;
  statusText: string;
  updated_at: string;
};

// বিশ্ব জাকের মঞ্জিল জামে মসজিদ, আটরশি
export const ATROSHI_MOSQUE_LAT = 23.45493;
export const ATROSHI_MOSQUE_LNG = 90.02281;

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

export function describeRelativePosition(lat: number, lng: number, landmarks: Landmark[]) {
  if (!landmarks || landmarks.length === 0) return 'বিশ্ব জাকের মঞ্জিল, আটরশি এলাকায়';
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
    return `ঠিক "${nearest.name}" এলাকায় আছেন`;
  }
  return `"${nearest.name}" থেকে প্রায় ${toBn(rounded)} মিটার দূরে`;
}

function createCircleGeoJSON(lng: number, lat: number, radiusMeters: number) {
  const points = 48;
  const coords: [number, number][] = [];
  const distanceX = radiusMeters / (111320 * Math.cos((lat * Math.PI) / 180));
  const distanceY = radiusMeters / 110574;

  for (let i = 0; i <= points; i++) {
    const theta = (i / points) * (2 * Math.PI);
    coords.push([lng + distanceX * Math.cos(theta), lat + distanceY * Math.sin(theta)]);
  }
  return {
    type: 'Feature' as const,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [coords],
    },
    properties: {},
  };
}

const SAT_SOURCES: Record<'esri' | 'google', string[]> = {
  esri: [
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  ],
  google: [
    'https://mt0.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    'https://mt2.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    'https://mt3.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
  ],
};

export default function Darbar3DMap({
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
  const isAdmin = currentUser.role === 'admin';

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const [satProvider, setSatProvider] = useState<'google' | 'esri'>('google');
  const [is3D, setIs3D] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  // Smart Label Controls to prevent clutter when there are many landmarks
  const [labelMode, setLabelMode] = useState<'smart' | 'all' | 'hidden'>('smart');
  const [currentZoom, setCurrentZoom] = useState<number>(18);
  const [focusedLandmarkId, setFocusedLandmarkId] = useState<string | null>(null);

  const labelModeRef = useRef<'smart' | 'all' | 'hidden'>('smart');
  useEffect(() => {
    labelModeRef.current = labelMode;
  }, [labelMode]);

  const focusedLandmarkIdRef = useRef<string | null>(null);
  useEffect(() => {
    focusedLandmarkIdRef.current = focusedLandmarkId;
  }, [focusedLandmarkId]);

  const [localLandmarks, setLocalLandmarks] = useState<Landmark[]>(landmarks);
  useEffect(() => {
    setLocalLandmarks(landmarks);
  }, [landmarks]);

  const localLandmarksRef = useRef<Landmark[]>(localLandmarks);
  useEffect(() => {
    localLandmarksRef.current = localLandmarks;
  }, [localLandmarks]);

  const locationsRef = useRef<MemberLocation[]>(locations);
  useEffect(() => {
    locationsRef.current = locations;
  }, [locations]);

  const profilesRef = useRef<ProfileLite[]>(profiles);
  useEffect(() => {
    profilesRef.current = profiles;
  }, [profiles]);

  const [projectedLandmarks, setProjectedLandmarks] = useState<ProjectedLandmark[]>([]);
  const [projectedMembers, setProjectedMembers] = useState<ProjectedMember[]>([]);
  const [selectedLandmarkPopup, setSelectedLandmarkPopup] = useState<ProjectedLandmark | null>(null);
  const [selectedMemberPopup, setSelectedMemberPopup] = useState<ProjectedMember | null>(null);

  // Admin Pinning State
  const [pinMode, setPinMode] = useState(false);
  const pinModeRef = useRef(false);
  const [clickedLatLng, setClickedLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [projectedTempPin, setProjectedTempPin] = useState<{ x: number; y: number } | null>(null);
  const [newLandmarkName, setNewLandmarkName] = useState('');
  const [newLandmarkRadius, setNewLandmarkRadius] = useState(25);
  const [savingPin, setSavingPin] = useState(false);

  // Offline Member Team Check-in
  const [offlineMemberId, setOfflineMemberId] = useState('');
  const [selectedLandmarkId, setSelectedLandmarkId] = useState('');
  const [teamCheckinMsg, setTeamCheckinMsg] = useState('');

  useEffect(() => {
    pinModeRef.current = isAdmin && pinMode;
  }, [pinMode, isAdmin]);

  function shouldShowLandmarkLabel(lm: Landmark, zoom: number, mode: 'smart' | 'all' | 'hidden', focusedId: string | null) {
    if (mode === 'hidden') return false;
    if (focusedId === lm.id) return true;
    if (mode === 'all') return true;

    // 'smart' mode: Zoom >= 17.8 হলে সব নাম দেখায়; এর নিচে জুম আউট করলে শুধু বড় স্থাপনা/মাঠের নাম দেখায়
    if (zoom >= 17.8) return true;
    return lm.radius_meters >= 40;
  }

  function updateOverlayPositions() {
    const map = mapRef.current;
    const container = mapContainerRef.current;
    if (!map || !container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    const zoomNow = map.getZoom();
    setCurrentZoom(Number(zoomNow.toFixed(1)));

    const lms = localLandmarksRef.current;
    const locs = locationsRef.current;
    const profs = profilesRef.current;
    const modeNow = labelModeRef.current;
    const focusedNow = focusedLandmarkIdRef.current;

    const nextLms: ProjectedLandmark[] = lms
      .filter((lm) => shouldShowLandmarkLabel(lm, zoomNow, modeNow, focusedNow))
      .map((lm) => {
        const pt = map.project([lm.lng, lm.lat]);
        const visible = pt.x >= -90 && pt.x <= width + 90 && pt.y >= -60 && pt.y <= height + 60;
        return { ...lm, x: pt.x, y: pt.y, visible };
      });
    setProjectedLandmarks(nextLms);

    const nextMems: ProjectedMember[] = [];
    locs.forEach((loc) => {
      const m = profs.find((p) => p.id === loc.user_id);
      if (!m || m.is_banned || m.duty_status !== 'on_duty') return;
      const pt = map.project([loc.lng, loc.lat]);
      const visible = pt.x >= -80 && pt.x <= width + 80 && pt.y >= -60 && pt.y <= height + 60;
      const isOfflineTeam = loc.source === 'team_checkin';
      const statusText =
        isOfflineTeam && loc.assigned_landmark_name
          ? `"${loc.assigned_landmark_name}" পয়েন্টে (টিম চেক-ইন)`
          : describeRelativePosition(loc.lat, loc.lng, lms);

      nextMems.push({
        user_id: m.id,
        full_name: m.full_name,
        district: m.district,
        x: pt.x,
        y: pt.y,
        visible,
        isOfflineTeam,
        statusText,
        updated_at: loc.updated_at,
      });
    });
    setProjectedMembers(nextMems);

    if (clickedLatLng) {
      const tempPt = map.project([clickedLatLng.lng, clickedLatLng.lat]);
      setProjectedTempPin({ x: tempPt.x, y: tempPt.y });
    } else {
      setProjectedTempPin(null);
    }
  }

  function syncCirclesGeoJSON(map: maplibregl.Map) {
    const circleSrc = map.getSource('landmark-circles') as maplibregl.GeoJSONSource | undefined;
    if (circleSrc) {
      circleSrc.setData({
        type: 'FeatureCollection',
        features: localLandmarksRef.current.map((lm) =>
          createCircleGeoJSON(lm.lng, lm.lat, lm.radius_meters)
        ),
      });
    }
  }

  function setupCircleLayer(map: maplibregl.Map) {
    if (!map.getSource('landmark-circles')) {
      map.addSource('landmark-circles', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getLayer('landmark-circles-fill')) {
      map.addLayer({
        id: 'landmark-circles-fill',
        type: 'fill',
        source: 'landmark-circles',
        paint: {
          'fill-color': '#f59e0b',
          'fill-opacity': 0.2,
        },
      });
    }
    if (!map.getLayer('landmark-circles-outline')) {
      map.addLayer({
        id: 'landmark-circles-outline',
        type: 'line',
        source: 'landmark-circles',
        paint: {
          'line-color': '#fde047',
          'line-width': 2.2,
        },
      });
    }
    syncCirclesGeoJSON(map);
  }

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const bounds: [[number, number], [number, number]] = [
      [ATROSHI_MOSQUE_LNG - 0.005, ATROSHI_MOSQUE_LAT - 0.0045],
      [ATROSHI_MOSQUE_LNG + 0.005, ATROSHI_MOSQUE_LAT + 0.0045],
    ];

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          'sat-source': {
            type: 'raster',
            tiles: SAT_SOURCES.google,
            tileSize: 256,
            attribution: 'Satellite View • বিশ্ব জাকের মঞ্জিল, আটরশি',
            maxzoom: 20,
          },
        },
        layers: [
          {
            id: 'satellite-layer',
            type: 'raster',
            source: 'sat-source',
          },
        ],
      },
      center: [ATROSHI_MOSQUE_LNG, ATROSHI_MOSQUE_LAT],
      zoom: 18,
      minZoom: 16,
      maxZoom: 20,
      pitch: 50,
      bearing: 0,
      maxPitch: 70,
      maxBounds: bounds,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      setupCircleLayer(map);
      setMapReady(true);
      updateOverlayPositions();
    });

    const onMoveOrRender = () => {
      updateOverlayPositions();
    };

    map.on('move', onMoveOrRender);
    map.on('zoom', onMoveOrRender);
    map.on('rotate', onMoveOrRender);
    map.on('pitch', onMoveOrRender);
    map.on('render', onMoveOrRender);

    map.on('click', (e) => {
      setSelectedLandmarkPopup(null);
      setSelectedMemberPopup(null);
      setFocusedLandmarkId(null);

      if (!pinModeRef.current) return;

      const coords = {
        lat: Number(e.lngLat.lat.toFixed(6)),
        lng: Number(e.lngLat.lng.toFixed(6)),
      };
      setClickedLatLng(coords);
      const pt = map.project([coords.lng, coords.lat]);
      setProjectedTempPin({ x: pt.x, y: pt.y });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    syncCirclesGeoJSON(map);
    updateOverlayPositions();
  }, [localLandmarks, locations, profiles, mapReady, clickedLatLng, labelMode, focusedLandmarkId]);

  function handleSwitchProvider() {
    const next = satProvider === 'google' ? 'esri' : 'google';
    setSatProvider(next);
    const map = mapRef.current;
    if (!map) return;

    const currentStyle = map.getStyle();
    if (!currentStyle) return;

    map.setStyle({
      ...currentStyle,
      sources: {
        ...currentStyle.sources,
        'sat-source': {
          type: 'raster' as const,
          tiles: SAT_SOURCES[next],
          tileSize: 256,
          attribution: 'Satellite View • বিশ্ব জাকের মঞ্জিল, আটরশি',
          maxzoom: 20,
        },
      },
    });

    map.once('styledata', () => {
      setupCircleLayer(map);
      updateOverlayPositions();
    });
  }

  function cycleLabelMode() {
    const next =
      labelMode === 'smart' ? 'all' : labelMode === 'all' ? 'hidden' : 'smart';
    setLabelMode(next);
  }

  function toggle3DMode() {
    if (!mapRef.current) return;
    const next3D = !is3D;
    setIs3D(next3D);
    mapRef.current.easeTo({
      pitch: next3D ? 50 : 0,
      bearing: 0,
      duration: 700,
    });
  }

  function recenterMosque() {
    if (!mapRef.current) return;
    setFocusedLandmarkId(null);
    mapRef.current.flyTo({
      center: [ATROSHI_MOSQUE_LNG, ATROSHI_MOSQUE_LAT],
      zoom: 18,
      pitch: is3D ? 50 : 0,
      bearing: 0,
      speed: 1.2,
    });
  }

  async function saveNewLandmark(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !clickedLatLng || !newLandmarkName.trim()) return;
    setSavingPin(true);

    const { data, error } = await supabase
      .from('darbar_landmarks')
      .insert({
        name: newLandmarkName.trim(),
        lat: clickedLatLng.lat,
        lng: clickedLatLng.lng,
        radius_meters: newLandmarkRadius,
        created_by: currentUser.id,
      })
      .select()
      .single();

    setSavingPin(false);

    if (!error && data) {
      const updated = [...localLandmarksRef.current, data as Landmark];
      localLandmarksRef.current = updated;
      setLocalLandmarks(updated);
      setNewLandmarkName('');
      setClickedLatLng(null);
      setProjectedTempPin(null);
      setPinMode(false);
      onRefresh();
    } else {
      alert('সেভ হয়নি: ' + (error?.message || 'অজানা ত্রুটি'));
    }
  }

  async function renameLandmark(lm: Landmark) {
    if (!isAdmin) return;
    const updatedName = prompt('স্থাপনার নতুন নাম লিখুন:', lm.name);
    if (!updatedName || !updatedName.trim() || updatedName.trim() === lm.name) return;

    const { error } = await supabase
      .from('darbar_landmarks')
      .update({ name: updatedName.trim() })
      .eq('id', lm.id);

    if (!error) {
      const updated = localLandmarksRef.current.map((item) =>
        item.id === lm.id ? { ...item, name: updatedName.trim() } : item
      );
      localLandmarksRef.current = updated;
      setLocalLandmarks(updated);
      onRefresh();
    } else {
      alert('নাম পরিবর্তন হয়নি: ' + error.message);
    }
  }

  async function deleteLandmark(id: string) {
    if (!isAdmin) return;
    if (!confirm('এই স্থাপনাটি ম্যাপ থেকে মুছে ফেলতে চান?')) return;
    const { error } = await supabase.from('darbar_landmarks').delete().eq('id', id);
    if (!error) {
      const updated = localLandmarksRef.current.filter((item) => item.id !== id);
      localLandmarksRef.current = updated;
      setLocalLandmarks(updated);
      if (selectedLandmarkPopup?.id === id) setSelectedLandmarkPopup(null);
      if (focusedLandmarkId === id) setFocusedLandmarkId(null);
      onRefresh();
    }
  }

  async function handleTeamCheckin(e: React.FormEvent) {
    e.preventDefault();
    setTeamCheckinMsg('');
    const lm = localLandmarks.find((l) => l.id === selectedLandmarkId);
    if (!offlineMemberId || !lm) return;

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
      setTeamCheckinMsg(`সফল! ওই মেম্বার এখন ৩ডি ম্যাপে "${lm.name}" পয়েন্টে দেখাচ্ছে।`);
      setOfflineMemberId('');
      onRefresh();
    }
  }

  const onDutyLocations = locations.filter((loc) => {
    const m = profiles.find((p) => p.id === loc.user_id);
    return m && !m.is_banned && m.duty_status === 'on_duty';
  });

  const activeMembers = profiles.filter((p) => !p.is_banned);

  const labelModeText =
    labelMode === 'smart'
      ? 'নাম: স্মার্ট (জুম অনুযায়ী)'
      : labelMode === 'all'
      ? 'নাম: সবগুলো চালু'
      : 'নাম: লুকানো';

  return (
    <div className="space-y-5">
      {/* 3D Map Header & Controls */}
      <div className="bg-[#0d1210] border border-amber-500/40 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-300 flex items-center gap-2">
              <Navigation className="w-5 h-5 text-emerald-400" />
              বিশ্ব জাকের মঞ্জিল, আটরশি • ৩ডি লাইভ ম্যাপ
            </h2>
            <p className="text-[11px] text-gray-400">
              জুম করলে সব স্থাপনার নাম ফুটে ওঠে • দূরে গেলে জটলা এড়াতে স্মার্টভাবে নাম ছাঁকে
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={cycleLabelMode}
              className="px-3 py-2 rounded-xl text-xs font-extrabold border bg-zinc-900 border-amber-400/50 text-amber-200 flex items-center gap-1"
            >
              {labelMode === 'hidden' ? (
                <EyeOff className="w-4 h-4 text-rose-400" />
              ) : (
                <Eye className="w-4 h-4 text-amber-300" />
              )}
              {labelModeText}
            </button>

            <button
              onClick={handleSwitchProvider}
              className="px-3 py-2 rounded-xl text-xs font-extrabold border bg-amber-500/20 border-amber-400/60 text-amber-200 flex items-center gap-1"
            >
              <Layers className="w-4 h-4" />
              {satProvider === 'google' ? 'Esri ভিউ' : 'Google ভিউ'}
            </button>

            <button
              onClick={toggle3DMode}
              className="px-3 py-2 rounded-xl text-xs font-extrabold bg-emerald-600/20 border border-emerald-400/50 text-emerald-200 flex items-center gap-1"
            >
              <Compass className="w-4 h-4" />
              {is3D ? '2D ভিউ' : '3D ভিউ'}
            </button>

            <button
              onClick={recenterMosque}
              className="px-3 py-2 rounded-xl text-xs font-extrabold bg-zinc-900 border border-amber-500/40 text-amber-300"
            >
              মসজিদ কেন্দ্র
            </button>

            {isAdmin && (
              <button
                onClick={() => {
                  const next = !pinMode;
                  setPinMode(next);
                  setClickedLatLng(null);
                  setProjectedTempPin(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border ${
                  pinMode
                    ? 'bg-red-600 border-red-400 text-white'
                    : 'bg-amber-400 text-black border-amber-300'
                }`}
              >
                <Plus className="w-4 h-4" />
                {pinMode ? 'পিন বন্ধ করুন' : 'স্থাপনা যোগ করুন'}
              </button>
            )}
          </div>
        </div>

        {/* Admin-Only Map Pinning Form */}
        {isAdmin && pinMode && (
          <div className="bg-amber-950/40 border border-amber-400/60 rounded-xl p-3.5 space-y-3">
            <p className="text-xs text-amber-200 font-semibold">
              ম্যাপে যে স্থাপনার নাম বসাতে চান (যেমন: জামে মসজিদের সাদা গম্বুজ, হরিণ শালা, মাদ্রাসা), ঠিক তার ওপর ক্লিক করুন:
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
                  <option value={15}>ছোট রুম/গলি/গেট (১৫ মিটার)</option>
                  <option value={25}>মাঝারি স্থাপনা (২৫ মিটার)</option>
                  <option value={45}>বড় মাঠ/এলাকা (৪৫ মিটার)</option>
                </select>
                <button
                  type="submit"
                  disabled={savingPin}
                  className="bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs rounded-xl py-2"
                >
                  {savingPin ? 'সেভ হচ্ছে...' : 'ম্যাপে স্থায়ীভাবে সেভ করুন'}
                </button>
              </form>
            ) : (
              <p className="text-[11px] text-emerald-300 animate-pulse">
                এখন ম্যাপের ওপর ঠিক ওই স্থাপনার জায়গাটায় ক্লিক করুন...
              </p>
            )}
          </div>
        )}

        {/* Smooth 3D Map Container + Smart Floating HTML Labels Layer */}
        <div className="w-full h-[440px] sm:h-[520px] rounded-2xl overflow-hidden border border-emerald-500/40 shadow-2xl relative select-none">
          <div ref={mapContainerRef} className="w-full h-full" />

          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            {projectedLandmarks
              .filter((lm) => lm.visible)
              .map((lm) => {
                const isFocused = focusedLandmarkId === lm.id;
                return (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMemberPopup(null);
                      setSelectedLandmarkPopup(lm);
                    }}
                    style={{
                      transform: `translate(${lm.x}px, ${lm.y}px) translate(-50%, -100%)`,
                    }}
                    className="pointer-events-auto absolute top-0 left-0 flex flex-col items-center group cursor-pointer"
                  >
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap border shadow-[0_4px_12px_rgba(0,0,0,0.9)] transition ${
                        isFocused
                          ? 'bg-amber-400 text-black border-white scale-110'
                          : 'bg-[#070b09]/90 text-amber-300 border-amber-400/80 group-hover:scale-105'
                      }`}
                    >
                      📍 {lm.name}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-amber-400 border border-black mt-0.5" />
                  </button>
                );
              })}

            {projectedMembers
              .filter((m) => m.visible)
              .map((m) => (
                <button
                  key={m.user_id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedLandmarkPopup(null);
                    setSelectedMemberPopup(m);
                  }}
                  style={{
                    transform: `translate(${m.x}px, ${m.y}px) translate(-50%, -100%)`,
                  }}
                  className="pointer-events-auto absolute top-0 left-0 flex flex-col items-center cursor-pointer"
                >
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap border shadow-lg ${
                      m.isOfflineTeam
                        ? 'bg-sky-950/95 text-sky-200 border-sky-400'
                        : 'bg-emerald-950/95 text-emerald-200 border-emerald-400'
                    }`}
                  >
                    {m.full_name}
                  </span>
                  <span
                    className={`w-3.5 h-3.5 rounded-full border-2 border-white mt-1 ${
                      m.isOfflineTeam ? 'bg-sky-400' : 'bg-emerald-400 animate-pulse'
                    }`}
                  />
                </button>
              ))}

            {projectedTempPin && (
              <div
                style={{
                  transform: `translate(${projectedTempPin.x}px, ${projectedTempPin.y}px) translate(-50%, -100%)`,
                }}
                className="absolute top-0 left-0 flex flex-col items-center"
              >
                <span className="bg-red-600 text-white border-2 border-white px-2.5 py-0.5 rounded-md text-[11px] font-extrabold whitespace-nowrap shadow-xl">
                  নতুন পিন
                </span>
                <span className="w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-white mt-1 shadow-[0_0_12px_#ef4444]" />
              </div>
            )}
          </div>

          {selectedLandmarkPopup && (
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-72 z-30 bg-[#0a0f0d]/95 border border-amber-400/60 rounded-2xl p-3.5 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-amber-300">📍 {selectedLandmarkPopup.name}</p>
                  <p className="text-xs text-gray-300 mt-0.5">
                    সীমানা ব্যাসার্ধ: {toBn(selectedLandmarkPopup.radius_meters)} মিটার
                  </p>
                </div>
                <button
                  onClick={() => setSelectedLandmarkPopup(null)}
                  className="text-xs text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-zinc-800"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {selectedMemberPopup && (
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 z-30 bg-[#0a0f0d]/95 border border-emerald-400/60 rounded-2xl p-3.5 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-white">
                    {selectedMemberPopup.full_name}{' '}
                    <span className="text-xs text-emerald-300 font-normal">
                      ({selectedMemberPopup.district})
                    </span>
                  </p>
                  <p className="text-xs text-amber-300 font-semibold mt-0.5">
                    {selectedMemberPopup.statusText}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedMemberPopup(null)}
                  className="text-xs text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-zinc-800"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-300 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block border border-white" />
              লাইভ GPS মেম্বার
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-sky-400 inline-block border border-white" />
              টিম চেক-ইন (MB ছাড়া মেম্বার)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-400/40 border border-amber-400 inline-block" />
              দরবার স্থাপনা সীমানা
            </span>
          </div>
          <span className="text-amber-300/90">
            জুম: {toBn(currentZoom)}x • প্রদর্শিত নাম: {toBn(projectedLandmarks.filter((l) => l.visible).length)}/{toBn(localLandmarks.length)}
          </span>
        </div>
      </div>

      {/* Live Relative Position List */}
      <div className="bg-[#0d1210] border border-emerald-500/30 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm sm:text-base font-extrabold text-emerald-300 flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
          স্থাপনা সাপেক্ষে অন-ডিউটি মেম্বারদের অবস্থান ({toBn(onDutyLocations.length)} জন)
        </h3>
        {onDutyLocations.length === 0 ? (
          <p className="text-xs text-gray-400">
            বর্তমানে কোনো অন-ডিউটি মেম্বারের লোকেশন পাওয়া যায়নি। ওপরে "ডিউটি শুরু করুন" চাপলে লোকেশন দেখা যাবে।
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {onDutyLocations.map((loc) => {
              const member = profiles.find((p) => p.id === loc.user_id);
              if (!member) return null;
              const statusText =
                loc.source === 'team_checkin' && loc.assigned_landmark_name
                  ? `"${loc.assigned_landmark_name}" পয়েন্টে ডিউটিতে আছেন`
                  : describeRelativePosition(loc.lat, loc.lng, localLandmarks);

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
                        second: '2-digit',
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

      {/* Offline Member Team Check-in */}
      <div className="bg-[#0d1210] border border-sky-500/30 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm sm:text-base font-extrabold text-sky-300 flex items-center gap-2">
          <Users className="w-4 h-4" />
          টিম লিডার চেক-ইন (যাদের ফোনে MB নেই তাদের অবস্থান দিন)
        </h3>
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
            {localLandmarks.map((lm) => (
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

      {/* Saved Landmarks List */}
      {localLandmarks.length > 0 && (
        <div className="bg-[#0d1210] border border-amber-500/30 rounded-2xl p-5 space-y-2">
          <h4 className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
            <MapPin className="w-4 h-4" />
            দরবার শরিফের চিহ্নিত স্থাপনাসমূহ ({toBn(localLandmarks.length)}টি)
          </h4>
          <div className="grid sm:grid-cols-2 gap-2 pt-1">
            {localLandmarks.map((lm) => (
              <div
                key={lm.id}
                className="flex items-center justify-between bg-black/50 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setFocusedLandmarkId(lm.id);
                    mapRef.current?.flyTo({
                      center: [lm.lng, lm.lat],
                      zoom: 18.8,
                      pitch: is3D ? 50 : 0,
                      speed: 1.2,
                    });
                  }}
                  className="text-left hover:text-amber-300 transition"
                >
                  <b className="text-white">{lm.name}</b>{' '}
                  <span className="text-gray-400">({toBn(lm.radius_meters)} মি.)</span>
                </button>
                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => renameLandmark(lm)}
                      className="text-amber-400 hover:text-amber-300 p-1"
                      title="নাম এডিট করুন"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteLandmark(lm.id)}
                      className="text-red-400 hover:text-red-300 p-1"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}