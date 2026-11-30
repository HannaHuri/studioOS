"use client";

// The case picker — a demo of the product's "בחירת תיקים" window (Figma: צ'ט המשפט, node 19092:19015).
// Demo only: the list is made up, and confirming doesn't change the cases the chat runs on.
import { useEffect, useMemo, useState } from "react";
import { Clock, Plus, Search, X } from "lucide-react";
import { c, dk } from "./theme";

type PickCase = { kind: string; num: string; name: string; related?: boolean };
const label = (k: PickCase) => `${k.kind} • ${k.num} — ${k.name}`;

const DEMO_CASES: PickCase[] = [
  { kind: 'ת"א', num: "12345-67-89", name: 'יעקב אברמוב נ׳ המרכז הרפואי קדם בע"מ' },
  { kind: 'ת"א', num: "45210-03-24", name: 'עזבון אברמוב נ׳ מגדל חברה לביטוח בע"מ' },
  { kind: 'ת"א', num: "34567-89-01", name: "שרה יוסף וייץ נ׳ דוד פרץ" },
  { kind: 'ע"א', num: "23456-78-90", name: "אורי אברהם נ׳ מאיה גולד" },
  { kind: 'ת"פ', num: "45678-90-12", name: "פלוני נ׳ אלמוני" },
  { kind: 'ה"פ', num: "12345-67-88", name: 'משה כהן ובניו בע"מ נ׳ משה לוי ובניו בע"מ' },
  { kind: 'ת"א', num: "34567-89-02", name: "שרה יוסף וייץ נ׳ דוד פרץ", related: true },
  { kind: 'ע"א', num: "23456-78-91", name: "אורי אברהם נ׳ מאיה גולד" },
  { kind: 'ה"פ', num: "12345-67-87", name: 'משה כהן ובניו בע"מ נ׳ משה לוי ובניו בע"מ' },
  { kind: 'ת"א', num: "34567-89-03", name: "שרה יוסף וייץ נ׳ דוד פרץ", related: true },
  { kind: 'ע"א', num: "23456-78-92", name: "אורי אברהם נ׳ מאיה גולד" },
  { kind: 'ת"פ', num: "45678-90-13", name: "פלוני נ׳ אלמוני" },
  { kind: 'ת"א', num: "34567-89-04", name: "שרה יוסף וייץ נ׳ דוד פרץ" },
];

const FONT = "Noto Sans Hebrew, Noto Sans, sans-serif";

type Props = { onClose: () => void; isDark: boolean; initial: string[] };

// mounted fresh on each open, so it starts from the chat's cases every time
export function CasePicker({ open, ...props }: Props & { open: boolean }) {
  return open ? <CasePickerWindow {...props} /> : null;
}

function CasePickerWindow({ onClose, isDark, initial }: Props) {
  const [tab, setTab] = useState<"recent" | "search">("recent");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>(initial);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  const shown = useMemo(() => DEMO_CASES.filter((k) => !q || label(k).includes(q)), [q]);

  const text = isDark ? dk.text : c.text;
  const blue = isDark ? dk.blue : c.primary;
  const line = isDark ? dk.border : "#e6e9ef";
  const toggle = (num: string) => setPicked((p) => (p.includes(num) ? p.filter((x) => x !== num) : [...p, num]));

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center px-6" style={{ backgroundColor: "rgba(15,23,42,0.32)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        role="dialog" aria-modal aria-label="בחירת תיקים" dir="rtl"
        className="relative w-full max-w-[976px] rounded-lg flex gap-12 pt-14 pb-10 pr-14 pl-16"
        style={{ height: "min(744px, calc(100vh - 48px))", backgroundColor: isDark ? dk.surface : "white", boxShadow: "0 8px 32px rgba(0,0,0,0.16)", fontFamily: FONT }}
      >
        <button onClick={onClose} aria-label="סגירה" title="סגירה" className="absolute size-7 flex items-center justify-center rounded" style={{ top: 12, left: 16, color: text }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = c.hoverBg)} onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}>
          <X size={16} />
        </button>

        {/* right: title, views, and the picked cases */}
        <div className="w-[256px] flex-shrink-0 flex flex-col">
          <h2 className="absolute text-[20px]" style={{ top: 24, color: c.textLight }}>בחירת תיקים</h2>
          {([["recent", "בשימוש לאחרונה", Clock], ["search", "חיפוש", Search]] as const).map(([k, name, Icon]) => (
            <button key={k} onClick={() => setTab(k)} className="flex items-center gap-3 h-10 px-4 rounded text-[16px] mb-2"
              style={{ backgroundColor: tab === k ? (isDark ? "#243354" : "#e6f0fc") : "transparent", color: text }}>
              <Icon size={18} style={{ color: c.iconGray }} />{name}
            </button>
          ))}
          <div className="mt-auto mb-auto pt-16 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[13px]">
              <span style={{ color: text }}>תיקים שנבחרו ({picked.length})</span>
              <button onClick={() => setPicked([])} className="underline" style={{ color: blue }}>נקה הכל</button>
            </div>
            {picked.map((num) => {
              const k = DEMO_CASES.find((x) => x.num === num)!;
              return (
                <div key={num} className="flex items-center gap-1.5 h-6 px-2 rounded text-[13px]" style={{ backgroundColor: isDark ? "#243354" : "#e6f0fc", color: text }}>
                  <span className="truncate flex-1">{label(k)}</span>
                  <button onClick={() => toggle(num)} aria-label="הסרה" className="flex-shrink-0" style={{ color: c.iconGray }}><X size={12} /></button>
                </div>
              );
            })}
          </div>
        </div>

        {/* left: search and the list */}
        <div className="flex-1 min-w-0 flex flex-col">
          <label className="flex items-center gap-2 h-[42px] px-3 rounded border flex-shrink-0" style={{ borderColor: isDark ? dk.border : c.inputBorder }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש תיק לפי שם או מספר" className="flex-1 bg-transparent outline-none text-[15px]" style={{ color: text }} />
            <Search size={16} style={{ color: c.iconGray }} />
          </label>
          <div className="flex-1 min-h-0 overflow-y-auto docs-scroll mt-2">
            {shown.map((k) => {
              const on = picked.includes(k.num);
              return (
                <label key={k.num} className="flex items-center gap-3 h-9 border-b cursor-pointer text-[14px]" style={{ borderColor: line }}>
                  <input type="checkbox" checked={on} onChange={() => toggle(k.num)} className="size-4 flex-shrink-0" style={{ accentColor: c.primary }} />
                  <span className="truncate flex-1" style={{ color: on ? blue : text }}>{label(k)}</span>
                  {k.related && (
                    <span className="flex items-center gap-1.5 flex-shrink-0 text-[12.5px]" style={{ color: c.textGray }}>
                      <span className="flex items-center justify-center w-6 h-5 rounded border" style={{ borderColor: c.border }}><Plus size={11} /></span>
                      תיקים קשורים
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          <div className="flex gap-3 pt-5 flex-shrink-0" dir="ltr">
            <button onClick={onClose} className="h-10 px-5 rounded text-[15px] text-white" style={{ backgroundColor: c.primary }}>אישור</button>
            <button onClick={onClose} className="h-10 px-5 rounded border text-[15px]" style={{ borderColor: c.border, color: text }}>ביטול</button>
          </div>
        </div>
      </div>
    </div>
  );
}
