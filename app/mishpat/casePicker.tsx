"use client";

// The case picker — a demo of the product's "בחירת תיקים" window (Figma: צ'ט המשפט, node 19092:19015).
// Demo only: the list is made up, and confirming doesn't change the cases the chat runs on.
// The search view mirrors the product's number search (case type, number, month-year). Users typed
// a number and pressed אישור, missing the arrow that added it, so here אישור adds what's typed too,
// and "הוספה" (or Enter) adds it to the list for picking more than one case.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Clock, Plus, Search, X } from "lucide-react";
import { c, dk, FONT, RED } from "./theme";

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
  // found only by the number search, so the demo has cases to add there
  { kind: 'ע"ע', num: "41672-07-25", name: 'א. אשקר אלומיניום בע"מ נ׳ פלוני' },
  { kind: 'ע"ע', num: "52818-03-24", name: "מ. לוי נ׳ חברת השמירה בע\"מ" },
];
const IN_RECENT = 13; // the first ones are the "recently used" list


type Props = { onClose: () => void; isDark: boolean; initial: string[] };

// mounted fresh on each open, so it starts from the chat's cases every time
export function CasePicker({ open, onClose, ...props }: Props & { open: boolean }) {
  // the "התיק נוסף" toast outlives the window, so it lives out here; it sits above the disclaimer footer
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(id);
  }, [toast]);
  return (
    <>
      {open && <CasePickerWindow {...props} onClose={onClose} onConfirm={(note) => { if (note) setToast(note); onClose(); }} />}
      {toast && (
        <div role="status" className="fixed left-1/2 z-[80] flex items-center gap-2 px-4 py-2.5 rounded-md shadow-lg text-[13px]"
          style={{ bottom: "112px", transform: "translateX(-50%)", backgroundColor: "#2b3247", color: "white", fontFamily: FONT, direction: "rtl" }}>
          <Check size={15} />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}

const MAX = 5; // the product lets a chat run on up to 5 cases
type Err = "" | "partial" | "missing" | "max";
const ERR_TEXT: Record<Exclude<Err, "">, string> = {
  partial: "מספר התיק לא שלם. יש להשלים את כל השדות",
  missing: "התיק לא נמצא, כדאי לבדוק את המספר",
  max: `אפשר לבחור עד ${MAX} תיקים. כדי להוסיף תיק, יש להסיר אחד מהרשימה`,
};

function CasePickerWindow({ onClose, onConfirm, isDark, initial }: Props & { onConfirm: (note: string) => void }) {
  const [tab, setTab] = useState<"recent" | "search">("recent");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>(initial);
  // number search: the case number and its month-year part, as the product splits them
  const [num, setNum] = useState("");
  const [my, setMy] = useState("");
  const [err, setErr] = useState<Err>("");
  const [flash, setFlash] = useState(""); // the chip just added, outlined for a moment
  const numRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (tab === "search") numRef.current?.focus(); }, [tab]);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(""), 1200);
    return () => clearTimeout(id);
  }, [flash]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  const shown = useMemo(() => DEMO_CASES.slice(0, IN_RECENT).filter((k) => !q || label(k).includes(q)), [q]);

  const text = isDark ? dk.text : c.text;
  const blue = isDark ? dk.blue : c.primary;
  const line = isDark ? dk.border : "#e6e9ef";
  const full = picked.length >= MAX;
  const toggle = (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : p.length >= MAX ? p : [...p, n]));
  const clearFields = () => { setNum(""); setMy(""); setErr(""); numRef.current?.focus(); };
  // adds the typed case; returns the list after adding, or null when the fields can't be added
  const addTyped = (): string[] | null => {
    if (!num && !my) return picked;
    if (num.length < 4 || !/^\d{2}-\d{2}$/.test(my)) { setErr("partial"); return null; }
    const k = DEMO_CASES.find((x) => x.num === `${num}-${my}`);
    if (!k) { setErr("missing"); return null; }
    if (!picked.includes(k.num) && full) { setErr("max"); return null; }
    const next = picked.includes(k.num) ? picked : [...picked, k.num];
    setPicked(next); setFlash(k.num); setNum(""); setMy(""); setErr("");
    numRef.current?.focus();
    return next;
  };
  // אישור adds what's still in the fields, then says what was added once the window is gone
  const confirm = () => {
    const next = tab === "search" ? addTyped() : picked;
    if (!next) return;
    const added = next.filter((n) => !initial.includes(n)).map((n) => DEMO_CASES.find((x) => x.num === n)!);
    onConfirm(added.length === 1 ? `התיק נוסף: ${added[0].kind} ${added[0].num} - ${added[0].name}` : added.length > 1 ? `נוספו ${added.length} תיקים` : "");
  };
  // month-year typed as digits gets its dash; a whole pasted number fills both fields
  const onMy = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 4); setMy(d.length > 2 ? `${d.slice(0, 2)}-${d.slice(2)}` : d); setErr(""); };
  const onPaste = (e: React.ClipboardEvent) => {
    const m = e.clipboardData.getData("text").trim().match(/^(\d{3,6})-(\d{2})-(\d{2})$/);
    if (m) { e.preventDefault(); setNum(m[1]); setMy(`${m[2]}-${m[3]}`); setErr(""); }
  };
  const onKey = (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); addTyped(); } };
  const fieldBorder = isDark ? dk.border : c.border;
  const field = "h-8 rounded border bg-transparent outline-none text-[14px] focus:border-[#0073ea]";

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
          <div className="mt-[88px] flex flex-col gap-2">
            <div className="flex items-center justify-between text-[13px]">
              <span style={{ color: text }}>תיקים שנבחרו ({picked.length})</span>
              <button onClick={() => setPicked([])} className="underline" style={{ color: blue }}>נקה הכל</button>
            </div>
            {picked.map((num) => {
              const k = DEMO_CASES.find((x) => x.num === num)!;
              return (
                <div key={num} className="flex items-center gap-1.5 h-6 px-2 rounded text-[13px] transition-shadow" style={{ backgroundColor: isDark ? "#243354" : "#e6f0fc", color: text, boxShadow: flash === num ? `inset 0 0 0 1.5px ${c.primary}` : "none" }}>
                  <span className="truncate flex-1">{label(k)}</span>
                  <button onClick={() => toggle(num)} aria-label="הסרה" className="flex-shrink-0" style={{ color: c.iconGray }}><X size={12} /></button>
                </div>
              );
            })}
            {full && <p className="text-[12.5px] mt-1" style={{ color: c.textGray }}>אפשר לבחור עד {MAX} תיקים</p>}
          </div>
        </div>

        {/* left: the recent list, or the number search */}
        <div className="flex-1 min-w-0 flex flex-col">
          {tab === "search" ? (
            <>
              <div className="flex items-center gap-2 flex-shrink-0" onPaste={onPaste}>
                <label className="relative flex-1 min-w-0">
                  <select aria-label="סוג תיק" className={`${field} w-full appearance-none pr-3 pl-8 cursor-pointer`} style={{ borderColor: fieldBorder, color: text, backgroundColor: isDark ? dk.surface : "white" }}>
                    <option>תיק בית משפט</option>
                    <option>תיק תעבורה</option>
                  </select>
                  <ChevronDown size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: c.iconGray }} />
                </label>
                {/* the number reads left to right, as it's written: 41672-07-25 */}
                <div className="flex items-center gap-1 flex-shrink-0" dir="ltr">
                  <input ref={numRef} value={num} onChange={(e) => { setNum(e.target.value.replace(/\D/g, "").slice(0, 6)); setErr(""); }} onKeyDown={onKey}
                    aria-label="מספר תיק" inputMode="numeric" className={`${field} w-24 px-3 text-center`}
                    style={{ borderColor: err === "partial" && num.length < 4 || err === "missing" ? RED : fieldBorder, color: text }} />
                  <span style={{ color: c.iconGray }}>-</span>
                  <input value={my} onChange={(e) => onMy(e.target.value)} onKeyDown={onKey}
                    aria-label="חודש ושנה" inputMode="numeric" className={`${field} w-[88px] px-2 text-center`}
                    style={{ borderColor: err === "partial" && !/^\d{2}-\d{2}$/.test(my) || err === "missing" ? RED : fieldBorder, color: text }} />
                </div>
                <button onClick={() => { if (!full) addTyped(); }} aria-disabled={full}
                  title={full ? `אפשר לבחור עד ${MAX} תיקים` : "הוספת התיק לרשימה, כדי לבחור עוד תיק"}
                  className={`h-8 px-4 rounded border text-[14px] flex-shrink-0 ${full ? "cursor-default" : "hover:bg-black/5"}`}
                  style={{ borderColor: fieldBorder, color: text, opacity: full ? 0.4 : 1 }}>הוספה</button>
                <button onClick={clearFields} className="text-[14px] flex-shrink-0 underline mr-1" style={{ color: blue }}>נקה</button>
              </div>
              {err && (
                <p role="alert" className="mt-2 text-[13px]" style={{ color: RED }}>{ERR_TEXT[err]}</p>
              )}
              <div className="flex-1" />
            </>
          ) : (<>
          <label className="flex items-center gap-2 h-8 px-3 rounded border flex-shrink-0" style={{ borderColor: isDark ? dk.border : c.inputBorder }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש תיק לפי שם או מספר" className="flex-1 bg-transparent outline-none text-[14px]" style={{ color: text }} />
            <Search size={16} style={{ color: c.iconGray }} />
          </label>
          <div className="flex-1 min-h-0 overflow-y-auto docs-scroll mt-2">
            {shown.map((k) => {
              const on = picked.includes(k.num);
              const off = !on && full; // at the limit, only picked cases can change
              return (
                <label key={k.num} title={off ? `אפשר לבחור עד ${MAX} תיקים` : undefined} className={`flex items-center gap-3 h-9 border-b text-[14px] ${off ? "cursor-default" : "cursor-pointer"}`} style={{ borderColor: line, opacity: off ? 0.4 : 1 }}>
                  <input type="checkbox" checked={on} disabled={off} onChange={() => toggle(k.num)} className="size-4 flex-shrink-0" style={{ accentColor: c.primary }} />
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
          </>)}
          <div className="flex gap-3 pt-5 flex-shrink-0" dir="ltr">
            <button onClick={confirm} className="h-10 px-5 rounded text-[15px] text-white" style={{ backgroundColor: c.primary }}>אישור</button>
            <button onClick={onClose} className="h-10 px-5 rounded border text-[15px]" style={{ borderColor: c.border, color: text }}>ביטול</button>
          </div>
        </div>
      </div>
    </div>
  );
}
