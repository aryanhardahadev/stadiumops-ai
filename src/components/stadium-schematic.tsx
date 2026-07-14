"use client";

import { Accessibility, Cross, ShieldCheck } from "lucide-react";
import type { OperationalStress, ZoneViewModel } from "./control-room-view-model";

interface StadiumSchematicProps {
  zones: ZoneViewModel[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
}

const stressLabel: Record<OperationalStress, string> = {
  normal: "Normal",
  elevated: "Elevated",
  high: "High",
  critical: "Critical",
};

const zonePositions: Record<string, { x: number; y: number }> = {
  "zone-gate-a": { x: 330, y: 46 },
  "zone-gate-b": { x: 615, y: 214 },
  "zone-gate-c": { x: 330, y: 382 },
  "zone-gate-d": { x: 45, y: 214 },
  "zone-north": { x: 330, y: 105 },
  "zone-fan-plaza": { x: 565, y: 350 },
};

export function StadiumSchematic({ zones, selectedZoneId, onSelectZone }: StadiumSchematicProps) {
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) ?? zones[0];
  const gateB = zones.find((zone) => zone.id === "zone-gate-b");
  const laneObstructed = Boolean(gateB && gateB.operationalStress !== "normal" && gateB.unresolvedCount > 0);

  return (
    <section className="venue-map" aria-labelledby="venue-map-title">
      <div className="section-heading venue-map__heading">
        <div>
          <h2 id="venue-map-title">Operational stress</h2>
          <p>Derived from approved incident reports · not sensor-measured crowd density</p>
        </div>
        <div className="stress-legend" aria-label="Operational stress legend">
          {(["normal", "elevated", "high", "critical"] as OperationalStress[]).map((level) => (
            <span key={level} className={`legend-key legend-key--${level}`}>
              <span aria-hidden="true" />
              {stressLabel[level]}
            </span>
          ))}
        </div>
      </div>

      <div className="stadium-stage">
        <svg
          className="stadium-svg"
          viewBox="0 0 660 430"
          role="group"
          aria-labelledby="stadium-title stadium-description"
        >
          <title id="stadium-title">Northbank Stadium operational schematic</title>
          <desc id="stadium-description">
            A report-derived operational diagram. {selectedZone.label} is selected with {stressLabel[selectedZone.operationalStress].toLowerCase()} operational stress and {selectedZone.unresolvedCount} unresolved {selectedZone.unresolvedCount === 1 ? "incident" : "incidents"}. This is not live crowd density.
          </desc>

          <path className="approach approach--north" d="M300 87 L300 28 L360 28 L360 87" />
          <path className="approach approach--east" d="M538 182 L642 182 L642 248 L538 248" />
          <path className="approach approach--south" d="M300 344 L300 410 L360 410 L360 344" />
          <path className="approach approach--west" d="M122 182 L18 182 L18 248 L122 248" />

          <ellipse className="stadium-bowl" cx="330" cy="215" rx="226" ry="144" />
          <ellipse className="stadium-concourse" cx="330" cy="215" rx="181" ry="112" />
          <rect className="pitch" x="239" y="139" width="182" height="152" rx="5" />
          <line className="pitch-line" x1="330" y1="139" x2="330" y2="291" />
          <circle className="pitch-line" cx="330" cy="215" r="28" />

          <text className="stand-label" x="330" y="119" textAnchor="middle">North stand</text>
          <text className="stand-label" x="330" y="323" textAnchor="middle">South stand</text>
          <text className="stand-label" x="155" y="219" textAnchor="middle" transform="rotate(-90 155 219)">West stand</text>
          <text className="stand-label" x="505" y="219" textAnchor="middle" transform="rotate(90 505 219)">East stand</text>

          <path className="accessible-route" d="M600 232 C548 232 540 255 500 262" />
          <text className="route-label" x="540" y="279" textAnchor="middle">Accessible route</text>
          <g className="map-facility" transform="translate(460 116)">
            <circle r="16" />
            <Cross size={15} x={-7.5} y={-7.5} aria-hidden="true" />
            <text x="0" y="28" textAnchor="middle">Medical</text>
          </g>
          <g className="map-facility" transform="translate(499 307)">
            <circle r="16" />
            <Accessibility size={15} x={-7.5} y={-7.5} aria-hidden="true" />
            <text x="0" y="28" textAnchor="middle">Access desk</text>
          </g>
          <g className="map-facility" transform="translate(579 172)">
            <circle r="16" />
            <ShieldCheck size={15} x={-7.5} y={-7.5} aria-hidden="true" />
            <text x="0" y="-23" textAnchor="middle">Checkpoint</text>
          </g>

          {zones.map((zone) => {
            const position = zonePositions[zone.id];
            if (!position) return null;
            const isSelected = zone.id === selectedZoneId;
            return (
              <g
                key={zone.id}
                className={`zone-marker zone-marker--${zone.operationalStress}${isSelected ? " is-selected" : ""}`}
                transform={`translate(${position.x} ${position.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${zone.label}, ${stressLabel[zone.operationalStress]} operational stress, ${zone.unresolvedCount} unresolved ${zone.unresolvedCount === 1 ? "incident" : "incidents"}`}
                aria-pressed={isSelected}
                onClick={() => onSelectZone(zone.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectZone(zone.id);
                  }
                }}
              >
                <rect className="zone-target" x="-24" y="-24" width="48" height="48" rx="8" />
                <path className="zone-shape" d="M0 -10 L9 -5 L9 5 L0 10 L-9 5 L-9 -5 Z" />
                <text className="zone-code" x="0" y="4" textAnchor="middle">{zone.code}</text>
                <text className="zone-state" x="0" y="34" textAnchor="middle">{stressLabel[zone.operationalStress]}</text>
              </g>
            );
          })}

          {laneObstructed ? (
            <g className="lane-obstruction" transform="translate(553 238)">
              <rect x="-53" y="-13" width="106" height="26" rx="6" />
              <Accessibility size={14} x={-45} y={-7} aria-hidden="true" />
              <text x="4" y="4" textAnchor="middle">Lane obstructed</text>
            </g>
          ) : null}
        </svg>

        <div className="selected-zone-readout" aria-live="polite">
          <span className={`stress-symbol stress-symbol--${selectedZone.operationalStress}`} aria-hidden="true" />
          <div>
            <span className="selected-zone-readout__label">Selected zone</span>
            <strong>{selectedZone.label}</strong>
          </div>
          <div className="selected-zone-readout__state">
            <strong>{stressLabel[selectedZone.operationalStress]}</strong>
            <span>{selectedZone.unresolvedCount} unresolved</span>
          </div>
        </div>
      </div>

      <ul className="zone-register" aria-label="Operational stress by zone">
        {zones.slice(0, 5).map((zone) => (
          <li key={zone.id}>
            <button
              type="button"
              className={zone.id === selectedZoneId ? "is-selected" : undefined}
              onClick={() => onSelectZone(zone.id)}
            >
              <span className={`stress-symbol stress-symbol--${zone.operationalStress}`} aria-hidden="true" />
              <span>{zone.label}</span>
              <span>{stressLabel[zone.operationalStress]}</span>
              <span>{zone.unresolvedCount}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
