import { MapContainer, TileLayer, Polyline, CircleMarker, Popup } from "react-leaflet";
import { formatDateTime, formatTemp } from "@/lib/utils";

export interface RoutePoint {
  latScaled: number;
  lngScaled: number;
  tempScaled: number;
  locationLabel: string;
  timestamp: string | number;
  breach: boolean;
}

export function RouteMap({ points }: { points: RoutePoint[] }) {
  const valid = points
    .map((p) => ({
      ...p,
      lat: p.latScaled / 1e6,
      lng: p.lngScaled / 1e6,
    }))
    .filter((p) => Math.abs(p.lat) > 0.001 || Math.abs(p.lng) > 0.001);

  if (!valid.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
        No GPS checkpoints logged for this batch yet.
      </div>
    );
  }

  const center: [number, number] = [
    valid[valid.length - 1].lat,
    valid[valid.length - 1].lng,
  ];
  const polylinePositions = valid.map((p) => [p.lat, p.lng] as [number, number]);

  return (
    <div className="h-72 w-full overflow-hidden rounded-xl border border-border">
      <MapContainer center={center} zoom={4} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {polylinePositions.length > 1 && (
          <Polyline positions={polylinePositions} pathOptions={{ color: "#0b6e75", weight: 3, dashArray: "6 6" }} />
        )}
        {valid.map((pt, idx) => (
          <CircleMarker
            key={`${pt.lat}-${pt.lng}-${idx}`}
            center={[pt.lat, pt.lng]}
            radius={8}
            pathOptions={{
              color: "#ffffff",
              weight: 2,
              fillColor: pt.breach ? "#ef4444" : "#10b981",
              fillOpacity: 0.95,
            }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-slate-900">
                  #{idx + 1} — {pt.locationLabel}
                </p>
                <p className="mt-1">
                  Temp:{" "}
                  <strong className={pt.breach ? "text-red-600" : "text-emerald-600"}>
                    {formatTemp(pt.tempScaled)} {pt.breach ? "(BREACH)" : "(OK)"}
                  </strong>
                </p>
                <p className="text-slate-600">{formatDateTime(pt.timestamp)}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
