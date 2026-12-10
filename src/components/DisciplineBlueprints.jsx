import React from "react";

export const PLE_DISCIPLINES = [
  {
    id: "structural",
    code: "A",
    badge: "(A) Structural engineering",
    title: "Design a structural frame to carry gravity and lateral loads.",
    subtitle: "Roof deck design",
    fileCount: 31,
    summary: "Steel deck & joists for gravity, snow drift & shear",
    spotlight: "rgba(220, 38, 38, 0.16)",
  },
  {
    id: "civil",
    code: "B",
    badge: "(B) Civil engineering",
    title: "Design a site layout for buildings, grading, and utility routes.",
    subtitle: "Site design",
    fileCount: 6,
    summary: "Campus & wetland buffer layout (IFC)",
    spotlight: "rgba(37, 99, 235, 0.16)",
  },
  {
    id: "electrical",
    code: "C",
    badge: "(C) Electrical engineering",
    title: "Design a switchboard and feeder layout for the connected loads.",
    subtitle: "LV cable sizing",
    fileCount: 30,
    summary: "32 feeders & branch circuits with voltage-drop limits",
    spotlight: "rgba(217, 119, 6, 0.16)",
  },
  {
    id: "mechanical",
    code: "D",
    badge: "(D) Mechanical engineering",
    title: "Design a cooling loop to reject the facility's heat load.",
    subtitle: "Cooling-tower LCC",
    fileCount: 50,
    summary: "Heat-rejection plant & 25-yr life-cycle cost + MEP clash",
    spotlight: "rgba(16, 185, 129, 0.16)",
  },
];

export function DisciplineIsoSvg({ discipline }) {
  if (discipline === "structural") {
    return (
      <svg viewBox="0 0 220 175" className="iso-svg" aria-hidden="true">
        {/* Isometric steel frame & roof deck */}
        <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
          <polygon points="30,68 112,24 196,60 114,104" fill="currentColor" fillOpacity="0.06" />
          {/* Roof joists */}
          <line x1="48" y1="58" x2="132" y2="94" strokeOpacity="0.55" />
          <line x1="68" y1="48" x2="152" y2="84" strokeOpacity="0.55" />
          <line x1="88" y1="37" x2="172" y2="73" strokeOpacity="0.55" />
          {/* Columns & lower frame */}
          <line x1="30" y1="68" x2="30" y2="128" strokeWidth="2.2" />
          <line x1="72" y1="86" x2="72" y2="146" strokeWidth="2.2" />
          <line x1="114" y1="104" x2="114" y2="164" strokeWidth="2.2" />
          <line x1="155" y1="82" x2="155" y2="142" strokeWidth="2.2" />
          <line x1="196" y1="60" x2="196" y2="120" strokeWidth="2.2" />
          {/* Bracing */}
          <line x1="30" y1="102" x2="114" y2="138" />
          <line x1="114" y1="138" x2="196" y2="94" />
          <line x1="114" y1="138" x2="155" y2="82" />
          <line x1="155" y1="142" x2="196" y2="60" />
        </g>
        {/* Red critical snow-drift / shear deck zone */}
        <g fill="none" stroke="#dc2626" strokeWidth="1.8" strokeLinejoin="round">
          <polygon points="104,76 138,58 172,73 138,91" fill="#dc2626" fillOpacity="0.14" />
          <line x1="104" y1="76" x2="104" y2="105" />
          <line x1="138" y1="91" x2="138" y2="120" />
          <line x1="172" y1="73" x2="172" y2="102" />
          <path d="M104,98 Q121,115 138,112 T172,95" />
        </g>
      </svg>
    );
  }

  if (discipline === "civil") {
    return (
      <svg viewBox="0 0 220 175" className="iso-svg" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
          {/* Site grading parcel */}
          <polygon points="18,92 118,38 206,82 106,138" fill="currentColor" fillOpacity="0.04" />
          {/* Wetland buffer */}
          <polygon points="62,86 105,62 138,79 95,103" strokeDasharray="3 3" strokeOpacity="0.7" />
          {/* Building 1 */}
          <polygon points="108,88 134,74 162,88 136,102" fill="currentColor" fillOpacity="0.12" />
          <polygon points="108,88 136,102 136,116 108,102" fill="currentColor" fillOpacity="0.08" />
          <polygon points="136,102 162,88 162,102 136,116" fill="currentColor" fillOpacity="0.16" />
          {/* Building 2 */}
          <polygon points="134,64 158,51 184,64 160,77" fill="currentColor" fillOpacity="0.12" />
          <polygon points="134,64 160,77 160,90 134,77" fill="currentColor" fillOpacity="0.08" />
          <polygon points="160,77 184,64 184,77 160,90" fill="currentColor" fillOpacity="0.16" />
        </g>
        {/* Red utility & stormwater corridor */}
        <g fill="none" stroke="#dc2626" strokeWidth="1.8">
          <polyline points="42,96 70,80 56,72 112,46 138,60" />
          <polyline points="56,96 104,122 146,100" strokeDasharray="4 2" />
          <circle cx="42" cy="96" r="2.5" fill="#dc2626" />
          <circle cx="146" cy="100" r="2.5" fill="#dc2626" />
        </g>
      </svg>
    );
  }

  if (discipline === "electrical") {
    return (
      <svg viewBox="0 0 220 175" className="iso-svg" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
          {/* Room floor & back wall */}
          <polygon points="18,118 118,64 206,108 106,162" fill="currentColor" fillOpacity="0.04" />
          <polygon points="18,118 118,64 118,22 18,76" fill="currentColor" fillOpacity="0.06" />
          <polygon points="118,64 206,108 206,66 118,22" fill="currentColor" fillOpacity="0.04" />
          {/* Transformer & equipment */}
          <polygon points="140,124 168,110 184,118 156,132" fill="currentColor" fillOpacity="0.12" />
          <polygon points="140,124 156,132 156,150 140,142" fill="currentColor" fillOpacity="0.08" />
          <polygon points="156,132 184,118 184,136 156,150" fill="currentColor" fillOpacity="0.15" />
          {/* Cable tray overhead */}
          <polyline points="56,72 118,40 182,72" strokeOpacity="0.6" />
        </g>
        {/* Red Switchboard Lineup & Feeder Conduits */}
        <g fill="none" stroke="#dc2626" strokeWidth="1.7" strokeLinejoin="round">
          <polygon points="62,92 106,68 122,76 78,100" fill="#dc2626" fillOpacity="0.18" />
          <polygon points="62,92 78,100 78,132 62,124" fill="#dc2626" fillOpacity="0.14" />
          <polygon points="78,100 122,76 122,108 78,132" fill="#dc2626" fillOpacity="0.22" />
          <line x1="92" y1="92" x2="92" y2="124" />
          <line x1="107" y1="84" x2="107" y2="116" />
          <polyline points="84,80 84,58 148,90 148,115" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 220 175" className="iso-svg" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
        {/* Plant slab */}
        <polygon points="18,114 118,60 206,104 106,158" fill="currentColor" fillOpacity="0.04" />
        {/* 4 Cooling Tower Cells */}
        {[0, 1, 2, 3].map((i) => {
          const dx = i * 16;
          const dy = i * 8;
          return (
            <g key={i} transform={`translate(${dx}, ${dy})`}>
              <polygon points="88,68 104,60 118,67 102,75" fill="currentColor" fillOpacity="0.12" />
              <polygon points="88,68 102,75 102,104 88,97" fill="currentColor" fillOpacity="0.08" />
              <polygon points="102,75 118,67 118,96 102,104" fill="currentColor" fillOpacity="0.16" />
            </g>
          );
        })}
        {/* Chiller */}
        <polygon points="44,104 66,92 84,101 62,113" fill="currentColor" fillOpacity="0.14" />
        <polygon points="44,104 62,113 62,130 44,121" fill="currentColor" fillOpacity="0.09" />
      </g>
      {/* Red Cooling Loop Piping + Heat Rejection Plumes */}
      <g fill="none" stroke="#dc2626" strokeWidth="1.7">
        <polyline points="62,118 88,130 148,100" />
        <polyline points="54,110 86,95" />
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M${103 + i * 16},${63 + i * 8} q-3,-8 2,-15`}
            strokeLinecap="round"
          />
        ))}
      </g>
    </svg>
  );
}
