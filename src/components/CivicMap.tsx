import { useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { MapPin } from 'lucide-react';
import type { LanguageCode } from '../types/car.ts';
import { useT } from '../lib/i18n.ts';

export interface MapMarkerItem {
  id: number | string;
  ticketId: string;
  title: string;
  category: string;
  areaColony: string;
  city?: string;
  status: string;
  isEmergency?: boolean;
  lat: number;
  lng: number;
}

interface CivicMapProps {
  lang?: LanguageCode;
  markers?: MapMarkerItem[];
  selectedLocation?: { lat: number; lng: number } | null;
  onSelectLocation?: (coords: { lat: number; lng: number }) => void;
  onMarkerClick?: (item: MapMarkerItem) => void;
  center?: { lat: number; lng: number };
  zoom?: number;
  heightClass?: string;
  interactivePinMode?: boolean;
  isLiveGpsPin?: boolean;
}

const DEFAULT_INDIA_CENTER = { lat: 28.6139, lng: 77.209 };

function MapRecenter({
  target,
  zoomLevel,
}: {
  target: { lat: number; lng: number } | null;
  zoomLevel: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target);
    const currentZoom = map.getZoom();
    if (currentZoom == null || currentZoom < zoomLevel) {
      map.setZoom(zoomLevel);
    }
  }, [map, target?.lat, target?.lng, zoomLevel]);

  return null;
}

export function CivicMap({
  lang = 'en',
  markers = [],
  selectedLocation = null,
  onSelectLocation,
  onMarkerClick,
  center,
  zoom = 11,
  heightClass = 'h-[360px]',
  interactivePinMode = false,
  isLiveGpsPin = false,
}: CivicMapProps) {
  const t = useT(lang);
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [activeMarker, setActiveMarker] = useState<MapMarkerItem | null>(null);

  const computedCenter =
    selectedLocation ??
    center ??
    (markers.length > 0
      ? { lat: markers[0].lat, lng: markers[0].lng }
      : DEFAULT_INDIA_CENTER);

  const handleMapClick = (ev: MapMouseEvent) => {
    if (!interactivePinMode || !onSelectLocation) return;
    const latLng = ev.detail.latLng;
    if (!latLng) return;
    onSelectLocation({
      lat: Math.round(latLng.lat * 1000000) / 1000000,
      lng: Math.round(latLng.lng * 1000000) / 1000000,
    });
  };

  if (!apiKey) {
    return (
      <div
        className={`${heightClass} w-full rounded-xl border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-6 text-center`}
      >
        <MapPin className="w-8 h-8 text-[#1D4ED8] mb-2" />
        <p className="text-sm font-semibold text-[#12265E]">{t.map.keyRequired}</p>
        <p className="text-xs text-slate-600 mt-1 max-w-sm">{t.map.keyDesc}</p>
        {selectedLocation && (
          <p className="mt-3 text-xs font-mono tabular-nums text-[#12265E] bg-white px-3 py-1.5 rounded-lg border border-slate-200">
            {t.map.pinLabel}: {selectedLocation.lat.toFixed(5)}, {selectedLocation.lng.toFixed(5)}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`${heightClass} w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative`}>
      <APIProvider apiKey={apiKey} language={lang === 'hi' ? 'hi' : 'en'} region="IN">
        <GoogleMap
          style={{ width: '100%', height: '100%' }}
          defaultCenter={computedCenter}
          defaultZoom={zoom}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          gestureHandling="greedy"
          disableDefaultUI={false}
          onClick={handleMapClick}
        >
          <MapRecenter target={selectedLocation} zoomLevel={isLiveGpsPin ? 16 : 15} />

          {selectedLocation && (
            <AdvancedMarker
              position={selectedLocation}
              title={isLiveGpsPin ? t.map.liveGpsPin : t.map.selectedPin}
              zIndex={isLiveGpsPin ? 100 : 50}
            >
              {isLiveGpsPin ? (
                <div className="relative flex items-center justify-center">
                  <span className="absolute w-10 h-10 rounded-full bg-[#1D4ED8]/25 animate-ping" />
                  <span className="w-8 h-8 rounded-full bg-[#1D4ED8]/20 border border-[#1D4ED8]/50 flex items-center justify-center">
                    <span className="w-4 h-4 rounded-full bg-[#1D4ED8] border-2 border-white shadow-md" />
                  </span>
                </div>
              ) : (
                <Pin background="#1D4ED8" borderColor="#12265E" glyphColor="#FFFFFF" />
              )}
            </AdvancedMarker>
          )}

          {markers.map((m) => (
            <AdvancedMarker
              key={m.id}
              position={{ lat: m.lat, lng: m.lng }}
              title={`${m.ticketId}: ${m.title}`}
              onClick={() => setActiveMarker(m)}
            >
              <Pin
                background={
                  m.isEmergency
                    ? '#DC2626'
                    : m.status === 'Resolved' || m.status === 'Closed'
                      ? '#047857'
                      : m.status === 'In Progress' || m.status === 'Assigned'
                        ? '#1D4ED8'
                        : '#D97706'
                }
                borderColor="#12265E"
                glyphColor="#FFFFFF"
                scale={m.isEmergency ? 1.18 : 0.95}
              />
            </AdvancedMarker>
          ))}

          {activeMarker && (
            <InfoWindow
              position={{ lat: activeMarker.lat, lng: activeMarker.lng }}
              onCloseClick={() => setActiveMarker(null)}
            >
              <div className="p-1 max-w-[220px] text-[#12265E]">
                <p className="text-[11px] font-mono text-slate-500">{activeMarker.ticketId}</p>
                <p className="text-xs font-semibold mt-0.5 leading-snug">{activeMarker.title}</p>
                <p className="text-[11px] text-slate-600 mt-1">
                  {activeMarker.areaColony}
                  {activeMarker.city ? `, ${activeMarker.city}` : ''}
                </p>
                <p className="text-[11px] mt-1 font-medium">
                  {activeMarker.isEmergency ? `${t.map.emergencyPrefix} · ` : ''}
                  {t.statuses[activeMarker.status] ?? activeMarker.status}
                </p>
                {onMarkerClick && (
                  <button
                    type="button"
                    onClick={() => onMarkerClick(activeMarker)}
                    className="mt-2 text-xs font-semibold text-[#1D4ED8] underline cursor-pointer"
                  >
                    {t.map.openComplaint}
                  </button>
                )}
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>

      {interactivePinMode && (
        <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-[#12265E] shadow-sm pointer-events-none">
          {t.map.clickHint}
          {selectedLocation
            ? ` (${selectedLocation.lat.toFixed(4)}, ${selectedLocation.lng.toFixed(4)})`
            : ''}
        </div>
      )}
    </div>
  );
}
