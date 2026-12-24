"use client";

import React, { useState } from "react";
import { MapPin, X, ExternalLink } from "lucide-react";

export interface PunchLocation {
  label: string;
  time?: string | null;
  latitude: number;
  longitude: number;
}

export function hasCoords(lat?: number | null, lng?: number | null) {
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
}

const fmtTime = (t?: string | null) =>
  t ? new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

export default function LocationMapModal({
  employeeName,
  employeeCode,
  locations,
  onClose,
}: {
  employeeName: string;
  employeeCode?: string;
  locations: PunchLocation[];
  onClose: () => void;
}) {
  const [active, setActive] = useState(0);
  const loc = locations[active];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-2xl rounded-t-xl sm:rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-700" /> Remote Location
            </h3>
            <p className="text-[11px] text-slate-500 truncate">
              {employeeName}
              {employeeCode ? ` · ${employeeCode}` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {locations.length > 1 && (
          <div className="flex gap-2 px-4 pt-3">
            {locations.map((l, i) => (
              <button
                key={l.label}
                type="button"
                onClick={() => setActive(i)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  i === active ? "bg-emerald-50 border-emerald-400 text-emerald-800" : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                {l.label}
                {l.time ? ` · ${fmtTime(l.time)}` : ""}
              </button>
            ))}
          </div>
        )}

        {loc ? (
          <div className="p-4 space-y-3">
            <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
              <iframe
                key={`${loc.latitude},${loc.longitude}`}
                title={`${loc.label} location`}
                src={`https://maps.google.com/maps?q=${loc.latitude},${loc.longitude}&z=16&output=embed`}
                className="w-full h-[320px] sm:h-[380px] border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600">
                <span className="font-semibold text-slate-800">{loc.label}</span>
                {loc.time ? ` at ${fmtTime(loc.time)}` : ""} · {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
              </span>
              <a
                href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
              >
                Open in Google Maps <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-slate-500">No location was shared for this day.</div>
        )}
      </div>
    </div>
  );
}
