import { useState, useEffect, useRef, useCallback, Component } from "react";

// ─── Error boundary ───────────────────────────────────────────────────────────
class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(e) { return { error: e }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: "sans-serif", direction: "rtl" }}>
          <h2 style={{ color: "#B71C1C" }}>حدث خطأ</h2>
          <pre style={{ fontSize: 12, whiteSpace: "pre-wrap", marginTop: 12, color: "#333", direction: "ltr", textAlign: "left" }}>
            {this.state.error.message}{"\n"}{this.state.error.stack}
          </pre>
          <button onClick={() => this.setState({ error: null })} style={{ marginTop: 16, padding: "8px 16px" }}>
            حاول مجدداً
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Leaflet loader ───────────────────────────────────────────────────────────
let leafletReady = false;
function loadLeaflet() {
  return new Promise((resolve) => {
    if (leafletReady && window.L) { resolve(); return; }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(link);
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.onload = () => { leafletReady = true; resolve(); };
    document.head.appendChild(script);
  });
}

// ─── Constants ────────────────────────────────────────────────────────────────
const MAX_DIST = 500;
const DEFAULT_CENTER = [31.9038, 35.2034];

const ETYPES = [
  { id: "fire",     label: "\u062D\u0631\u064A\u0642 \u0645\u0628\u0646\u0649",                      emoji: "\uD83D\uDD25", color: "#E53935" },
  { id: "rocket",   label: "\u0635\u0627\u0631\u0648\u062E / \u062C\u0633\u0645 \u0645\u062A\u0641\u062C\u0631",  emoji: "\uD83D\uDCA5", color: "#B71C1C" },
  { id: "accident", label: "\u062D\u0627\u062F\u062B \u0633\u064A\u0627\u0631\u0627\u062A",           emoji: "\uD83D\uDE97", color: "#F57C00" },
  { id: "gas",      label: "\u062A\u0633\u0631\u0628 \u063A\u0627\u0632",                             emoji: "\uD83D\uDCA8", color: "#7B1FA2" },
  { id: "rescue",   label: "\u0634\u062E\u0635 \u0645\u062D\u0627\u0635\u0631",                      emoji: "\uD83C\uDD98", color: "#C62828" },
  { id: "flood",    label: "\u0641\u064A\u0636\u0627\u0646\u0627\u062A",                              emoji: "\uD83C\uDF0A", color: "#1565C0" },
  { id: "collapse", label: "\u0627\u0646\u0647\u064A\u0627\u0631 \u0645\u0628\u0646\u0649",          emoji: "\uD83C\uDFDA", color: "#4E342E" },
  { id: "other",    label: "\u062D\u0627\u0644\u0629 \u0637\u0627\u0631\u0626\u0629 \u0623\u062E\u0631\u0649", emoji: "\uD83D\uDEA8", color: "#37474F" },
];

const SEED = [
  { id: 1, type: "fire",     lat: 31.9048, lng: 35.2044, desc: "\u062D\u0631\u064A\u0642 \u0641\u064A \u0627\u0644\u0637\u0627\u0628\u0642 \u0627\u0644\u062B\u0627\u0646\u064A\u060C \u062A\u0645 \u0625\u062E\u0644\u0627\u0621 \u0627\u0644\u0633\u0643\u0627\u0646", status: "active",   date: "9 \u0623\u0628\u0631\u064A\u0644\u060C 10:12", upvotes: 18 },
  { id: 2, type: "accident", lat: 31.9025, lng: 35.2060, desc: "\u062A\u0635\u0627\u062F\u0645 \u0628\u064A\u0646 \u0639\u062F\u0629 \u0645\u0631\u0643\u0628\u0627\u062A\u060C \u0627\u0644\u0637\u0631\u064A\u0642 \u0645\u063A\u0644\u0642", status: "active",   date: "9 \u0623\u0628\u0631\u064A\u0644\u060C 09:45", upvotes: 7  },
  { id: 3, type: "gas",      lat: 31.9055, lng: 35.2015, desc: "\u0631\u0627\u0626\u062D\u0629 \u063A\u0627\u0632 \u0642\u0648\u064A\u0629 \u0628\u0627\u0644\u0642\u0631\u0628 \u0645\u0646 \u0645\u0646\u0637\u0642\u0629 \u0633\u0643\u0646\u064A\u0629", status: "resolved", date: "8 \u0623\u0628\u0631\u064A\u0644\u060C 14:30", upvotes: 12 },
  { id: 4, type: "rocket",   lat: 31.9015, lng: 35.2075, desc: "\u062C\u0633\u0645 \u063A\u064A\u0631 \u0645\u0646\u0641\u062C\u0631 \u0641\u064A \u0623\u0631\u0636 \u0645\u0643\u0634\u0648\u0641\u0629", status: "active",   date: "9 \u0623\u0628\u0631\u064A\u0644\u060C 08:20", upvotes: 41 },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function haversine([lat1, lng1], [lat2, lng2]) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getEType(id) {
  return ETYPES.find(t => t.id === id) || ETYPES[ETYPES.length - 1];
}

function makeMarkerSvg(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
    <path d="M16 0C7.16 0 0 7.16 0 16c0 10 16 24 16 24s16-14 16-24C32 7.16 24.84 0 16 0z" fill="${color}" stroke="white" stroke-width="1.5"/>
    <circle cx="16" cy="16" r="7" fill="white" opacity="0.9"/>
  </svg>`;
}

function makeDragSvg(color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="48" viewBox="0 0 40 48">
    <path d="M20 0C9 0 0 9 0 20c0 12.5 20 28 20 28S40 32.5 40 20C40 9 31 0 20 0z" fill="${color}" stroke="white" stroke-width="2.5"/>
    <circle cx="20" cy="20" r="9" fill="white" opacity="0.95"/>
    <line x1="20" y1="14" x2="20" y2="26" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="14" y1="20" x2="26" y2="20" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}

// Fire truck SVG — used inside the FAB button
const FIRETRUCK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" width="36" height="22" fill="white">
  <!-- body -->
  <rect x="2" y="14" width="44" height="18" rx="3" fill="white" opacity="0.95"/>
  <!-- cab -->
  <rect x="38" y="8" width="20" height="24" rx="3" fill="white" opacity="0.95"/>
  <!-- windshield -->
  <rect x="42" y="11" width="13" height="10" rx="2" fill="#B71C1C" opacity="0.7"/>
  <!-- ladder on roof -->
  <rect x="4" y="11" width="34" height="3" rx="1" fill="white" opacity="0.8"/>
  <line x1="10" y1="11" x2="10" y2="14" stroke="#B71C1C" stroke-width="1.2"/>
  <line x1="18" y1="11" x2="18" y2="14" stroke="#B71C1C" stroke-width="1.2"/>
  <line x1="26" y1="11" x2="26" y2="14" stroke="#B71C1C" stroke-width="1.2"/>
  <!-- stripe -->
  <rect x="2" y="22" width="44" height="3" rx="0" fill="#B71C1C" opacity="0.5"/>
  <!-- wheels -->
  <circle cx="14" cy="32" r="6" fill="#333" stroke="white" stroke-width="1.5"/>
  <circle cx="14" cy="32" r="2.5" fill="white" opacity="0.6"/>
  <circle cx="50" cy="32" r="6" fill="#333" stroke="white" stroke-width="1.5"/>
  <circle cx="50" cy="32" r="2.5" fill="white" opacity="0.6"/>
  <!-- siren -->
  <rect x="28" y="7" width="6" height="4" rx="1" fill="#FFD600" opacity="0.9"/>
</svg>`;

// ─── MapView ──────────────────────────────────────────────────────────────────
function MapView({ reports, onMarkerClick, userPos, pinMode, onPinPlace, pendingPin, mapApiRef }) {
  const divRef        = useRef(null);
  const mapRef        = useRef(null);
  const userMarkerRef = useRef(null);
  const radiusRef     = useRef(null);
  const pinMarkerRef  = useRef(null);
  const markersRef    = useRef([]);

  const rPinMode = useRef(pinMode);
  const rUserPos = useRef(userPos);
  const rOnPin   = useRef(onPinPlace);
  useEffect(() => { rPinMode.current = pinMode;    }, [pinMode]);
  useEffect(() => { rUserPos.current = userPos;    }, [userPos]);
  useEffect(() => { rOnPin.current   = onPinPlace; }, [onPinPlace]);

  // init map once
  useEffect(() => {
    loadLeaflet().then(() => {
      if (!divRef.current || mapRef.current) return;
      const L = window.L;
      const map = L.map(divRef.current, { zoomControl: false })
        .setView(rUserPos.current || DEFAULT_CENTER, 15);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "\u00A9 OpenStreetMap",
      }).addTo(map);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      map.on("click", e => {
        if (!rPinMode.current || !rUserPos.current) return;
        const { lat, lng } = e.latlng;
        rOnPin.current([lat, lng], haversine(rUserPos.current, [lat, lng]));
      });
      mapRef.current = map;
      if (mapApiRef) mapApiRef.current = map;
    });
    return () => {
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      if (mapApiRef) mapApiRef.current = null;
    };
  }, []); // eslint-disable-line

  // user dot + radius circle
  useEffect(() => {
    if (!mapRef.current || !window.L || !userPos) return;
    const map = mapRef.current;
    const L   = window.L;
    const tid = setTimeout(() => {
      map.invalidateSize();
      if (userMarkerRef.current) userMarkerRef.current.remove();
      userMarkerRef.current = L.marker(userPos, {
        icon: L.divIcon({
          html: '<div style="width:16px;height:16px;background:#2979FF;border:3px solid white;border-radius:50%;box-shadow:0 0 0 6px rgba(41,121,255,0.22)"></div>',
          className: "", iconSize: [16, 16], iconAnchor: [8, 8],
        }),
        zIndexOffset: 500,
      }).addTo(map);
      if (radiusRef.current) { radiusRef.current.remove(); radiusRef.current = null; }
      if (pinMode) {
        map.setView(userPos, 13, { animate: true });
        radiusRef.current = L.circle(userPos, {
          radius: MAX_DIST, color: "#2979FF", fillColor: "#2979FF",
          fillOpacity: 0.09, weight: 2, dashArray: "7,5",
        }).addTo(map);
      }
    }, 50);
    return () => clearTimeout(tid);
  }, [userPos, pinMode]);

  // draggable pending pin
  useEffect(() => {
    if (!mapRef.current || !window.L) return;
    const map = mapRef.current;
    const L   = window.L;
    map.whenReady(() => {
      map.invalidateSize();
      if (pinMarkerRef.current) { pinMarkerRef.current.remove(); pinMarkerRef.current = null; }
      if (!pendingPin) return;
      const t = rPinMode.current ? getEType(rPinMode.current.type) : ETYPES[0];
      pinMarkerRef.current = L.marker(pendingPin, {
        icon: L.divIcon({ html: makeDragSvg(t.color), className: "", iconSize: [40, 48], iconAnchor: [20, 48], zIndexOffset: 1000 }),
        draggable: true,
      }).addTo(map).on("dragend", e => {
        const { lat, lng } = e.target.getLatLng();
        rOnPin.current([lat, lng], haversine(rUserPos.current, [lat, lng]));
      });
    });
  }, [pendingPin]);

  // report markers
  useEffect(() => {
    if (!mapRef.current || !window.L) return;
    const map = mapRef.current;
    const L   = window.L;
    map.whenReady(() => {
      map.invalidateSize();
      markersRef.current.forEach(m => m.remove());
      markersRef.current = [];
      reports.forEach(r => {
        const t = getEType(r.type);
        const m = L.marker([r.lat, r.lng], {
          icon: L.divIcon({ html: makeMarkerSvg(t.color), className: "", iconSize: [32, 40], iconAnchor: [16, 40] }),
        }).addTo(map).on("click", () => onMarkerClick(r));
        markersRef.current.push(m);
      });
    });
  }, [reports]);

  useEffect(() => {
    if (divRef.current) divRef.current.style.cursor = pinMode ? "crosshair" : "";
  }, [pinMode]);

  return <div ref={divRef} style={{ width: "100%", height: "100%" }} />;
}

// ─── Shared styles ────────────────────────────────────────────────────────────
const css = {
  lbl:    { fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", color: "#777", marginBottom: 7 },
  ta:     { width: "100%", border: "1px solid #E0E0E0", borderRadius: 10, padding: "10px 12px", fontSize: 13, fontFamily: "inherit", resize: "none", height: 72, outline: "none", color: "#222", background: "#fff", direction: "rtl", textAlign: "right" },
  bigBtn: (active) => ({ color: "#fff", borderRadius: 14, padding: 15, fontSize: 15, fontWeight: 700, border: "none", width: "100%", cursor: active ? "pointer" : "not-allowed", fontFamily: "inherit", background: active ? "#B71C1C" : "#ccc" }),
  actBtn: { background: "#fff", border: "1.5px solid #E0E0E0", borderRadius: 20, padding: "8px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: "#333" },
  back:   { background: "#F0F0F0", border: "none", borderRadius: "50%", width: 32, height: 32, fontSize: 16, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "#333", fontFamily: "inherit" },
  info:   (bg, color) => ({ background: bg, borderRadius: 10, padding: "11px 14px", fontSize: 13, color, display: "flex", alignItems: "flex-start", gap: 10, lineHeight: 1.6 }),
  // RTL sheet header
  sheetHdr: { padding: "12px 14px 10px", borderBottom: "0.5px solid #EBEBEB", display: "flex", alignItems: "center", gap: 10, flexShrink: 0, direction: "rtl" },
};

// ─── Sheet wrapper ────────────────────────────────────────────────────────────
function Sheet({ onClose, children }) {
  return (
    <div onClick={e => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.52)", zIndex: 9000, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div style={{ background: "#fff", borderRadius: "22px 22px 0 0", width: "100%", maxWidth: 500, maxHeight: "92vh", display: "flex", flexDirection: "column", direction: "rtl" }}>
        <div style={{ width: 38, height: 4, background: "#D0D0D0", borderRadius: 2, margin: "11px auto 0", flexShrink: 0 }} />
        {children}
      </div>
    </div>
  );
}

// ─── Step 2: pin strip ────────────────────────────────────────────────────────
function PinStrip({ pinOk, pinError, pendingPin, dist, onBack, onConfirm }) {
  return (
    <div style={{ position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 500, zIndex: 9000, background: "#fff", borderRadius: "18px 18px 0 0", boxShadow: "0 -4px 24px rgba(0,0,0,0.18)", padding: "14px 16px 28px", direction: "rtl" }}>
      <div style={{ width: 36, height: 4, background: "#D0D0D0", borderRadius: 2, margin: "0 auto 12px" }} />
      {!pendingPin && !pinError && (
        <div style={css.info("#E3F2FD", "#1565C0")}>
          <span style={{ fontSize: 22 }}>&#128070;</span>
          <span><strong>اضغط على الخريطة</strong> داخل الدائرة الزرقاء لتحديد موقع الحادثة</span>
        </div>
      )}
      {pinError && (
        <div style={css.info("#FFEBEE", "#C62828")}>
          <span style={{ fontSize: 20 }}>&#10060;</span>
          <span>{pinError} — يرجى الضغط أقرب إلى موقعك</span>
        </div>
      )}
      {pinOk && (
        <div style={css.info("#E8F5E9", "#2E7D32")}>
          <span style={{ fontSize: 20 }}>&#128205;</span>
          <div>
            <strong>تم تحديد الموقع — {dist} متر من موقعك</strong>
            <div style={{ fontSize: 11, color: "#555", marginTop: 3, direction: "ltr", textAlign: "left" }}>{pendingPin[0].toFixed(5)}, {pendingPin[1].toFixed(5)}</div>
            <div style={{ fontSize: 11, color: "#888", marginTop: 2 }}>يمكنك سحب الدبوس لضبط الموقع</div>
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button onClick={onConfirm} disabled={!pinOk} style={{ flex: 2, padding: 12, borderRadius: 12, border: "none", background: pinOk ? "#B71C1C" : "#ccc", color: "#fff", fontSize: 14, fontWeight: 700, cursor: pinOk ? "pointer" : "not-allowed", fontFamily: "inherit" }}>
          تأكيد الموقع &#8592;
        </button>
        <button onClick={onBack} style={{ flex: 1, padding: 12, borderRadius: 12, border: "1.5px solid #E0E0E0", background: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer", color: "#555", fontFamily: "inherit" }}>
          رجوع
        </button>
      </div>
    </div>
  );
}

// ─── Step 1: choose type ──────────────────────────────────────────────────────
function Step1({ selectedType, onSelect, onNext, onClose }) {
  return (
    <Sheet onClose={onClose}>
      <div style={css.sheetHdr}>
        <button onClick={onClose} style={css.back}>&#8594;</button>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>&#128665; بلاغ للدفاع المدني</div>
          <div style={{ fontSize: 11, color: "#999", marginTop: 1 }}>الخطوة 1 من 3 — نوع الحادثة</div>
        </div>
        <div style={{ marginRight: "auto", display: "flex", gap: 5 }}>
          {[1, 2, 3].map(i => <div key={i} style={{ width: i === 1 ? 20 : 8, height: 8, borderRadius: 4, background: i === 1 ? "#B71C1C" : "#E0E0E0" }} />)}
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
        <p style={css.lbl}>ما نوع الطارئ؟ <span style={{ color: "#E53935" }}>*</span></p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {ETYPES.map(t => (
            <div key={t.id} onClick={() => onSelect(t.id)}
              style={{ border: `2px solid ${selectedType === t.id ? t.color : "#E0E0E0"}`, background: selectedType === t.id ? t.color + "12" : "#fff", borderRadius: 12, padding: "12px 8px", textAlign: "center", cursor: "pointer" }}>
              <div style={{ fontSize: 24, marginBottom: 4 }}>{t.emoji}</div>
              <div style={{ fontSize: 11, fontWeight: 600, color: selectedType === t.id ? t.color : "#666", lineHeight: 1.4 }}>{t.label}</div>
            </div>
          ))}
        </div>
        <div style={css.info("#FFF8E1", "#E65100")}>
          <span>&#9888;&#65039;</span>
          <span>حالة خطر على الأرواح؟ اتصل فوراً على <strong>101</strong></span>
        </div>
        <button onClick={onNext} disabled={!selectedType} style={css.bigBtn(!!selectedType)}>
          التالي: تحديد الموقع على الخريطة &#8592;
        </button>
      </div>
    </Sheet>
  );
}

// ─── Step 3: details + submit ─────────────────────────────────────────────────
function Step3({ selType, pendingPin, dist, userPos, desc, onDescChange, onSubmit, onBack, busy }) {
  if (!selType || !pendingPin) return null;
  return (
    <Sheet onClose={onBack}>
      <div style={css.sheetHdr}>
        <button onClick={onBack} style={css.back}>&#8594;</button>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>&#128665; بلاغ للدفاع المدني</div>
          <div style={{ fontSize: 11, color: "#999", marginTop: 1 }}>الخطوة 3 من 3 — تفاصيل البلاغ</div>
        </div>
        <div style={{ marginRight: "auto", display: "flex", gap: 5 }}>
          {[1, 2, 3].map(i => <div key={i} style={{ width: i === 3 ? 20 : 8, height: 8, borderRadius: 4, background: "#B71C1C" }} />)}
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <p style={css.lbl}>نوع الحادثة</p>
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: selType.color + "12", borderRadius: 10, padding: "10px 12px" }}>
            <span style={{ fontSize: 24 }}>{selType.emoji}</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: selType.color }}>{selType.label}</span>
          </div>
        </div>
        <div>
          <p style={css.lbl}>موقع الحادثة (المحدد)</p>
          <div style={css.info("#E8F5E9", "#2E7D32")}>
            <span>&#128205;</span>
            <span style={{ direction: "ltr", textAlign: "left" }}>{pendingPin[0].toFixed(5)}, {pendingPin[1].toFixed(5)}</span>
            <span style={{ marginRight: "auto" }}>— <strong>{dist} متر منك</strong></span>
          </div>
        </div>
        <div>
          <p style={css.lbl}>موقعك الحالي (GPS)</p>
          <div style={css.info("#E3F2FD", "#1565C0")}>
            <div style={{ width: 8, height: 8, background: "#2979FF", borderRadius: "50%", flexShrink: 0, marginTop: 4 }} />
            <span>{userPos ? `${userPos[0].toFixed(4)}, ${userPos[1].toFixed(4)} \u00B7 GPS \u0646\u0634\u0637` : "\u062C\u0627\u0631\u064A \u062A\u062D\u062F\u064A\u062F \u0627\u0644\u0645\u0648\u0642\u0639\u2026"}</span>
          </div>
        </div>
        <div>
          <p style={css.lbl}>وصف مختصر (اختياري)</p>
          <textarea style={css.ta} placeholder="\u0635\u0641 \u0645\u0627 \u062A\u0631\u0627\u0647 \u062F\u0648\u0646 \u0627\u0644\u0627\u0642\u062A\u0631\u0627\u0628 \u0645\u0646 \u0645\u0648\u0642\u0639 \u0627\u0644\u062D\u0627\u062F\u062B\u0629\u2026" value={desc} onChange={e => onDescChange(e.target.value)} />
        </div>
        <div style={css.info("#FFF3E0", "#E65100")}>
          <span>&#128737;&#65039;</span>
          <span><strong>ابقَ بأمان.</strong> لا تقترب من مكان الحادثة. سيتولى الدفاع المدني المهمة.</span>
        </div>
        <button onClick={onSubmit} disabled={busy} style={css.bigBtn(!busy)}>
          {busy ? "\u062C\u0627\u0631\u064A \u0627\u0644\u0625\u0631\u0633\u0627\u0644\u2026" : "\uD83D\uDE92 \u0625\u0631\u0633\u0627\u0644 \u0628\u0644\u0627\u063A \u0644\u0644\u062F\u0641\u0627\u0639 \u0627\u0644\u0645\u062F\u0646\u064A"}
        </button>
      </div>
    </Sheet>
  );
}

// ─── Success ──────────────────────────────────────────────────────────────────
function SuccessSheet({ onClose }) {
  return (
    <Sheet onClose={onClose}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 32, minHeight: 280 }}>
        <div style={{ fontSize: 64 }}>&#128665;</div>
        <div style={{ fontSize: 20, fontWeight: 700 }}>تم إرسال البلاغ</div>
        <div style={{ fontSize: 14, color: "#666", textAlign: "center", lineHeight: 1.7 }}>تم إشعار الدفاع المدني.<br />ابقَ بأمان وابتعد عن موقع الحادثة.</div>
        <button onClick={onClose} style={{ ...css.actBtn, marginTop: 8, padding: "10px 28px", borderRadius: 12 }}>إغلاق</button>
      </div>
    </Sheet>
  );
}

// ─── Detail sheet ─────────────────────────────────────────────────────────────
function DetailSheet({ report: r, onClose, onUpvote }) {
  const t = getEType(r.type);
  return (
    <Sheet onClose={onClose}>
      <div style={{ width: "100%", height: 120, background: t.color + "18", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 52, flexShrink: 0, position: "relative" }}>
        {t.emoji}
        <button onClick={onClose} style={{ position: "absolute", top: 10, left: 12, background: "rgba(255,255,255,.9)", border: "none", borderRadius: "50%", width: 30, height: 30, cursor: "pointer", fontSize: 14, fontFamily: "inherit" }}>&#10005;</button>
        {r.status === "active" && (
          <div style={{ position: "absolute", top: 10, right: 12, background: "#E53935", color: "#fff", borderRadius: 20, padding: "3px 10px", fontSize: 11, fontWeight: 700 }}>
            &#9679; نشط
          </div>
        )}
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 13 }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 5 }}>{t.label}</div>
          <div style={{ fontSize: 13, color: "#666", marginBottom: 9, lineHeight: 1.6 }}>{r.desc}</div>
          <span style={{ background: r.status === "resolved" ? "#E8F5E9" : "#FFEBEE", color: r.status === "resolved" ? "#2E7D32" : "#C62828", borderRadius: 20, padding: "4px 12px", fontSize: 11, fontWeight: 700 }}>
            {r.status === "resolved" ? "\u2705 \u062A\u0645 \u062D\u0644\u0647" : "\uD83D\uDD34 \u0637\u0627\u0631\u0626 \u0646\u0634\u0637"}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {[["\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0628\u0644\u0627\u063A", r.date], ["\u0627\u0644\u062A\u0623\u064A\u064A\u062F\u0627\u062A", r.upvotes], ["\u062E\u0637 \u0627\u0644\u0639\u0631\u0636", r.lat.toFixed(4)], ["\u062E\u0637 \u0627\u0644\u0637\u0648\u0644", r.lng.toFixed(4)]].map(([k, v]) => (
            <div key={k} style={{ background: "#F5F5F5", borderRadius: 10, padding: "9px 11px" }}>
              <div style={{ fontSize: 10, color: "#888", marginBottom: 2 }}>{k}</div>
              <div style={{ fontSize: 12, fontWeight: 600 }}>{v}</div>
            </div>
          ))}
        </div>
        {r.type === "rocket" && (
          <div style={{ background: "#B71C1C", borderRadius: 12, padding: "12px 14px", color: "#fff" }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>&#9888; تحذير: جسم متفجر</div>
            <div style={{ fontSize: 13, lineHeight: 1.7, opacity: .95 }}>لا تقترب أو تلمس الجسم. ابتعد مسافة 300 متر على الأقل. أخلِ المنطقة فوراً وانتظر فرق الدفاع المدني وإزالة الألغام.</div>
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onUpvote} style={css.actBtn}>&#128077; تأكيد ({r.upvotes})</button>
          <button style={css.actBtn}>&#128279; مشاركة</button>
        </div>
      </div>
    </Sheet>
  );
}

// ─── Reports list ─────────────────────────────────────────────────────────────
function ReportsList({ reports, onSelect }) {
  const active   = reports.filter(r => r.status === "active");
  const resolved = reports.filter(r => r.status === "resolved");
  const Card = ({ r }) => {
    const t = getEType(r.type);
    return (
      <div onClick={() => onSelect(r)} style={{ background: "#fff", borderRadius: 14, padding: "12px 13px", display: "flex", alignItems: "center", gap: 11, cursor: "pointer", border: "0.5px solid #E8E8E8" }}>
        <div style={{ width: 42, height: 42, borderRadius: 11, background: t.color + "15", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>{t.emoji}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>{t.label}</div>
          <div style={{ fontSize: 11, color: "#888", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.desc}</div>
          <div style={{ fontSize: 10, color: "#bbb", marginTop: 3 }}>{r.date}</div>
        </div>
        <div style={{ background: r.status === "active" ? "#FFEBEE" : "#E8F5E9", color: r.status === "active" ? "#C62828" : "#2E7D32", borderRadius: 20, padding: "3px 9px", fontSize: 10, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>
          {r.status === "active" ? "\uD83D\uDD34 \u0646\u0634\u0637" : "\u2705 \u0645\u0646\u062A\u0647\u064A"}
        </div>
      </div>
    );
  };
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10, background: "#F7F7F7", direction: "rtl" }}>
      <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 2 }}>البلاغات ({reports.length})</div>
      {active.length   > 0 && <><p style={{ ...css.lbl, color: "#C62828", marginBottom: 6 }}>&#128308; نشطة ({active.length})</p>{active.map(r => <Card key={r.id} r={r} />)}</>}
      {resolved.length > 0 && <><p style={{ ...css.lbl, marginTop: 8, marginBottom: 6 }}>&#9989; تم حلها ({resolved.length})</p>{resolved.map(r => <Card key={r.id} r={r} />)}</>}
      {reports.length  === 0 && <div style={{ color: "#aaa", textAlign: "center", marginTop: 40, fontSize: 14 }}>لا توجد بلاغات بعد.</div>}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [reports, setReports]       = useState(SEED);
  const [tab, setTab]               = useState("map");
  const [userPos, setUserPos]       = useState(null);
  const leafletMapRef               = useRef(null);

  const [flowStep, setFlowStep]     = useState(0);
  const [selTypeId, setSelTypeId]   = useState(null);
  const [pinMode, setPinMode]       = useState(null);
  const [pendingPin, setPendingPin] = useState(null);
  const [pinError, setPinError]     = useState(null);
  const [desc, setDesc]             = useState("");
  const [busy, setBusy]             = useState(false);
  const [detailReport, setDetailReport] = useState(null);

  useEffect(() => {
    if (!document.getElementById("ss-style")) {
      const s = document.createElement("style");
      s.id = "ss-style";
      s.textContent = `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Cairo', 'Segoe UI', sans-serif; }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:.4} }
      `;
      document.head.appendChild(s);
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        p => setUserPos([p.coords.latitude, p.coords.longitude]),
        () => setUserPos(DEFAULT_CENTER)
      );
    } else {
      setUserPos(DEFAULT_CENTER);
    }
  }, []);

  const centerOnUser = useCallback(() => {
    if (leafletMapRef.current && userPos)
      leafletMapRef.current.setView(userPos, 16, { animate: true });
  }, [userPos]);

  const handlePinPlace = useCallback((pos, dist) => {
    setPendingPin(pos);
    setPinError(dist > MAX_DIST ? `${Math.round(dist)} \u0645\u062A\u0631 — \u0628\u0639\u064A\u062F \u062C\u062F\u0627\u064B (\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 ${MAX_DIST} \u0645\u062A\u0631)` : null);
  }, []);

  const openFlow = useCallback(() => {
    setSelTypeId(null); setPinMode(null); setPendingPin(null);
    setPinError(null); setDesc(""); setBusy(false); setFlowStep(1);
  }, []);

  const closeFlow = useCallback(() => {
    setFlowStep(0); setPinMode(null); setPendingPin(null); setPinError(null);
  }, []);

  const goStep2 = useCallback(() => {
    if (!selTypeId) return;
    setPinMode({ type: selTypeId }); setPendingPin(null); setPinError(null); setFlowStep(2);
  }, [selTypeId]);

  const goStep3 = useCallback(() => setFlowStep(3), []);

  const backToStep1 = useCallback(() => {
    setPinMode(null); setPendingPin(null); setPinError(null); setFlowStep(1);
  }, []);

  const backToStep2 = useCallback(() => setFlowStep(2), []);

  const submitReport = useCallback(async () => {
    if (!selTypeId || !pendingPin || busy) return;
    setBusy(true);
    await new Promise(r => setTimeout(r, 800));
    const t = getEType(selTypeId);
    setReports(prev => [{
      id: Date.now(), type: selTypeId, status: "active",
      desc: desc.trim() || t.label,
      lat: pendingPin[0], lng: pendingPin[1],
      date: new Date().toLocaleString("ar-EG", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }),
      upvotes: 1,
    }, ...prev]);
    setBusy(false); setPinMode(null); setFlowStep(4);
    await new Promise(r => setTimeout(r, 1800));
    setFlowStep(0);
  }, [selTypeId, pendingPin, desc, busy]);

  const upvote = useCallback(() => {
    if (!detailReport) return;
    const id = detailReport.id;
    setReports(prev => prev.map(r => r.id === id ? { ...r, upvotes: r.upvotes + 1 } : r));
    setDetailReport(prev => ({ ...prev, upvotes: prev.upvotes + 1 }));
  }, [detailReport]);

  const activeCount = reports.filter(r => r.status === "active").length;
  const selType     = selTypeId ? getEType(selTypeId) : null;
  const dist        = userPos && pendingPin ? Math.round(haversine(userPos, pendingPin)) : null;
  const pinOk       = !!pendingPin && !pinError;

  return (
    <ErrorBoundary>
      <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "#F0F0F0", maxWidth: 500, margin: "0 auto", direction: "rtl" }}>

        {/* Top bar */}
        <div style={{ background: "#B71C1C", color: "#fff", padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, boxShadow: "0 2px 10px rgba(0,0,0,0.25)" }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>&#128665; سيف سبوت</div>
            <div style={{ fontSize: 11, opacity: .82, marginTop: 1 }}>الإبلاغ عن حالات الطوارئ — الدفاع المدني</div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {activeCount > 0 && (
              <div style={{ background: "#fff", color: "#B71C1C", borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 700, animation: "blink 1.4s infinite" }}>
                &#9679; {activeCount} نشط
              </div>
            )}
            <div style={{ background: "rgba(255,255,255,.2)", borderRadius: 8, padding: "4px 9px", fontSize: 12, fontWeight: 600 }}>
              {reports.length} بلاغ
            </div>
          </div>
        </div>

        {/* Map */}
        {tab === "map" && (
          <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", inset: 0 }}>
              <MapView
                reports={reports}
                onMarkerClick={r => setDetailReport(r)}
                userPos={userPos}
                pinMode={pinMode}
                onPinPlace={handlePinPlace}
                pendingPin={pendingPin}
                mapApiRef={leafletMapRef}
              />
            </div>

            {/* Overlay */}
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1000 }}>
              {/* Emergency strip */}
              <div style={{ position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)", background: "rgba(183,28,28,0.88)", color: "#fff", borderRadius: 20, padding: "5px 16px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>
                &#9742;&#65039; خطر على الأرواح؟ اتصل على <span style={{ fontSize: 15 }}>101</span>
              </div>

              {/* Active count */}
              <div style={{ position: "absolute", bottom: 16, right: 14, background: "#fff", borderRadius: 12, padding: "8px 12px", border: ".5px solid #E0E0E0", boxShadow: "0 2px 8px rgba(0,0,0,.12)" }}>
                <strong style={{ display: "block", fontSize: 20, fontWeight: 800, color: "#B71C1C" }}>{activeCount}</strong>
                <span style={{ fontSize: 11, color: "#888" }}>حالة نشطة</span>
              </div>

              {/* Center on GPS */}
              <button onClick={centerOnUser} title="\u0627\u0644\u0639\u0648\u062F\u0629 \u0644\u0645\u0648\u0642\u0639\u064A"
                style={{ position: "absolute", bottom: 90, left: 16, width: 46, height: 46, borderRadius: "50%", background: "#fff", border: "2px solid #ddd", boxShadow: "0 2px 10px rgba(0,0,0,.2)", cursor: "pointer", pointerEvents: "auto", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>
                &#127919;
              </button>

              {/* Report FAB — fire truck SVG */}
              {flowStep === 0 && (
                <button onClick={openFlow} title="\u0625\u0631\u0633\u0627\u0644 \u0628\u0644\u0627\u063A"
                  style={{ position: "absolute", bottom: 16, left: 16, width: 64, height: 64, borderRadius: "50%", background: "#B71C1C", border: "3px solid #fff", boxShadow: "0 4px 20px rgba(183,28,28,.65)", cursor: "pointer", pointerEvents: "auto", display: "flex", alignItems: "center", justifyContent: "center" }}
                  dangerouslySetInnerHTML={{ __html: FIRETRUCK_SVG }}
                />
              )}
            </div>
          </div>
        )}

        {/* Reports tab */}
        {tab === "reports" && (
          <ReportsList reports={reports} onSelect={r => { setDetailReport(r); setTab("map"); }} />
        )}

        {/* Bottom nav */}
        <div style={{ background: "#fff", borderTop: ".5px solid #E0E0E0", display: "flex", flexShrink: 0 }}>
          {[{ id: "map", icon: "\uD83D\uDDFA\uFE0F", label: "\u0627\u0644\u062E\u0631\u064A\u0637\u0629" }, { id: "reports", icon: "\uD83D\uDCCB", label: "\u0627\u0644\u0628\u0644\u0627\u063A\u0627\u062A" }].map(n => (
            <div key={n.id} onClick={() => setTab(n.id)}
              style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", padding: "8px 0 10px", fontSize: 10, cursor: "pointer", gap: 2, color: tab === n.id ? "#B71C1C" : "#999", fontWeight: tab === n.id ? 700 : 400 }}>
              <span style={{ fontSize: 20 }}>{n.icon}</span>
              {n.label}
            </div>
          ))}
        </div>

        {/* Flow */}
        {flowStep === 1 && <Step1 selectedType={selTypeId} onSelect={setSelTypeId} onNext={goStep2} onClose={closeFlow} />}
        {flowStep === 2 && <PinStrip pinOk={pinOk} pinError={pinError} pendingPin={pendingPin} dist={dist} onBack={backToStep1} onConfirm={goStep3} />}
        {flowStep === 3 && <Step3 selType={selType} pendingPin={pendingPin} dist={dist} userPos={userPos} desc={desc} onDescChange={setDesc} onSubmit={submitReport} onBack={backToStep2} busy={busy} />}
        {flowStep === 4 && <SuccessSheet onClose={closeFlow} />}
        {detailReport && <DetailSheet report={detailReport} onClose={() => setDetailReport(null)} onUpvote={upvote} />}
      </div>
    </ErrorBoundary>
  );
}
