"use client";

// Bottom of the icon-only right bar (Hanna, 2026-12-13): help, model and version.
// The live product shows these as "?", a "3.5-flash" chip and a "Ver. 2.9.2" chip; dev is turning the
// bar into icons only, so here each one keeps its job but takes a 32px slot. The model stays its own
// item (model switching may come back), the version stays as short text so it can be read at a glance.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronUp, ExternalLink, HelpCircle, X } from "lucide-react";
import { c, dk, FONT } from "./theme";

export const APP_VERSION = "2.9.2";
export const MODEL_NAME = "gemini-3.5-flash";
const MODELS = [MODEL_NAME];
const MODEL_SHORT = "3.5-flash"; // what fits the bar, as on the product chip today
const GUIDE_URL = "#"; // the full guide lives outside the prototype

/* ── Tooltip that opens to the left of the bar (replaces the browser's own title tooltip) ── */
export function SideTip({ label, isDark, children }: { label: string; isDark?: boolean; children: ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative flex" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)} onMouseDown={() => setShow(false)}>
      {children}
      {show && (
        <div
          role="tooltip"
          className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded pointer-events-none z-[150]"
          style={{
            right: "calc(100% + 12px)", padding: "4px 8px", fontSize: 12, lineHeight: "16px", fontFamily: FONT, direction: "rtl",
            backgroundColor: isDark ? dk.text : c.text, color: isDark ? dk.bg : "white",
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

/* ── Panel frame shared by help and version: opens to the left of the bar, against its bottom,
   with no dimming (Hanna, 2026-12-13: one behaviour for both). X, Esc or a click outside closes. ── */
function Popup({ width, anchor, onClose, label, children }: { width: number; anchor: HTMLElement | null; onClose: () => void; label: string; children: ReactNode }) {
  // its bottom lines up with the bottom of the item that opened it, so it opens next to it (Hanna, 2026-12-13)
  const r = anchor?.getBoundingClientRect();
  const bottom = r ? Math.max(16, window.innerHeight - r.bottom) : 16;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[200]" onClick={onClose}>
      <div
        role="dialog" aria-label={label}
        className="absolute flex flex-col rounded-lg bg-white"
        style={{
          right: 68, bottom, width, maxWidth: "calc(100vw - 80px)", maxHeight: `calc(100vh - ${bottom + 64}px)`,
          boxShadow: "0 4px 16px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.04)",
          direction: "rtl", fontFamily: FONT, color: c.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose} aria-label="סגירה"
          className="absolute size-8 flex items-center justify-center rounded hover:bg-[#f5f6f8] transition-colors z-10"
          style={{ top: 8, left: 8, color: c.iconGray }}
        >
          <X size={20} />
        </button>
        {children}
      </div>
    </div>
  );
}

/* ── Help: the welcome window (Figma "פופאפ ראשוני") ── */
function WelcomeArt() {
  // stand-in for the Figma illustration "Icons / 90 / Instructions" — dev takes the real asset from Figma
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" fill="none" aria-hidden>
      <path d="M30 14h22l12 12v34a4 4 0 0 1-4 4H30a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z" fill="white" stroke="#323338" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M52 14v12h12" stroke="#323338" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="40" cy="38" r="12" fill="#8fc1ff" />
      <path d="M36 50h8M37 54h6M38 58h4" stroke="#323338" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M37 42l3-6 3 6" stroke="#0073ea" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 26l-4-3M20 36h-5M24 18l-2-5" stroke="#323338" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M18 12l3-6 3 6Z" fill="#0073ea" />
      <circle cx="66" cy="68" r="2.5" stroke="#323338" strokeWidth="1.4" />
      <circle cx="72" cy="60" r="1.6" fill="#323338" />
    </svg>
  );
}

const WELCOME: { title: string; lines: string[]; bullets?: boolean }[] = [
  { title: "איך זה עובד?", lines: ["צ'אט המשפט יכול לסייע בניתוח והתמצאות במסמכי תיק, ובהכנת טיוטות.", "חשוב לזכור - הוא כמו מתמחה חרוץ ומסור, אבל עדיין לומד את המקצוע."] },
  { title: "מה צ'אט המשפט יכול לעשות עבורכם", bullets: true, lines: ["לסכם ולאתר מידע במסמכי התיק", "לסייע בהכנת טיוטות להחלטות ופסקי דין", "לענות על שאלות ממוקדות לגבי תוכן התיק", "לסייע בעריכה לשונית והצעות ניסוח"] },
  { title: "כיצד לקבל את התוצאות הטובות ביותר", bullets: true, lines: ["שאלו שאלות ממוקדות וברורות", "בחרו רק את סוגי המסמכים הרלוונטיים לשאלתכם", "כוונו אותו אם התשובות נראות חלקיות", "התייחסו אליו כאל מתמחה שזקוק להדרכה והכוונה"] },
  { title: "חשוב לדעת", bullets: true, lines: ["אחוז הדיוק עומד על כ-80%", "אין למערכת זיכרון משיחה לשיחה", "יש לבדוק את התוצרים לפני השימוש בהם", "הימנעו מלבקש הפניות למספרי עמודים, יש לבדוק תאריכים ומספרים", "הצ׳אט מכיר רק את מסמכי התיק הנבחר. הוא אינו חשוף לפסיקה, חקיקה וספרות."] },
  { title: "טיפ לשימוש יעיל", lines: ["ככל שתבחרו פחות מסמכים ותשאלו שאלות ממוקדות יותר, כך תקבלו תשובות מדויקות ומהירות יותר."] },
  { title: "עצה ידידותית", lines: ["אל תנסו ״לאתגר״ את המערכת - היא תעבוד הכי טוב כשתעזרו לה להצליח. חשבו על זה כמו על עבודה עם מתמחה: ככל שההנחיות יהיו ברורות יותר, כך התוצאות יהיו טובות יותר."] },
];

export function HelpModal({ anchor, onClose }: { anchor: HTMLElement | null; onClose: () => void }) {
  return (
    <Popup width={608} anchor={anchor} onClose={onClose} label="ברוכים הבאים למערכת צ'אט המשפט">
      <a
        href={GUIDE_URL} target="_blank" rel="noreferrer"
        className="absolute flex items-center gap-1 underline hover:opacity-80"
        style={{ top: 12, right: 16, fontSize: 14, color: c.primary }}
      >
        למדריך המלא
        <ExternalLink size={16} />
      </a>
      <div className="flex flex-col items-center" style={{ padding: "24px 24px 0" }}>
        <WelcomeArt />
        <h2 style={{ marginTop: 24, fontSize: 20, fontWeight: 500, lineHeight: "28px" }}>ברוכים הבאים למערכת צ'אט המשפט</h2>
      </div>
      {/* scrollbar on the right, light grey, no arrows — the product's docs-scroll (Hanna, 2026-12-13) */}
      <div className="overflow-y-auto docs-scroll" dir="ltr" style={{ margin: "24px 8px 24px 0", padding: "0 16px 8px 24px", fontSize: 14, lineHeight: "20px" }}>
        <div dir="rtl">
        {WELCOME.map((s, i) => (
          <div key={s.title} style={{ marginTop: i ? 20 : 0 }}>
            <div style={{ fontWeight: 600 }}>{s.title}</div>
            {s.lines.map((l) => <div key={l}>{s.bullets ? `- ${l}` : l}</div>)}
          </div>
        ))}
        </div>
      </div>
    </Popup>
  );
}

/* ── Version: release notes (Figma "עדכוני גרסה") — dated sections, newest open ── */
type Note = { text: string; ticket: string };
const RELEASES: { date: string; groups: { title: string; notes: Note[] }[] }[] = [
  {
    date: "22/10/2026",
    groups: [{
      title: "תכונות",
      notes: [
        { text: "נוספו הרשאות גישה לתיקים שהמשתמש אינו מוגדר בהם כמוטב, לאחר הצהרת שימוש.", ticket: "210146" },
        { text: "שונתה מגבלת המילים בדוגמאות למגבלה מצטברת של 50 אלף מילים, המתחלקת בין עד 5 דוגמאות, במקום מגבלה של 10 אלף מילים לכל דוגמה.", ticket: "211677" },
        { text: "נוספה אפשרות לייצא תשובה או שיחה לקובץ וורד.", ticket: "210775" },
        { text: "בהיסטוריית השיחות, נוסף סינון כברירת מחדל לפי התיקים שהמשתמש משוחח איתם בשיחה הנוכחית.", ticket: "210829" },
      ],
    }],
  },
  {
    date: "17/09/2026",
    groups: [
      { title: "תכונות", notes: [{ text: "נוספה ספריית פרומפטים לשמירה ושיתוף של שאלות.", ticket: "208412" }] },
      { title: "תיקונים", notes: [{ text: "תוקנה גלילת השיחה כאשר מתקבלת תשובה ארוכה.", ticket: "208530" }] },
    ],
  },
];

export function ReleaseNotesModal({ anchor, onClose }: { anchor: HTMLElement | null; onClose: () => void }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set([RELEASES[0].date]));
  const toggle = (d: string) => setOpen((s) => { const n = new Set(s); if (n.has(d)) n.delete(d); else n.add(d); return n; });
  return (
    <Popup width={496} anchor={anchor} onClose={onClose} label="עדכוני גרסה">
      <div style={{ padding: "16px 20px 0", fontSize: 14, color: c.textLight }}>
        עדכוני גרסה
        <span style={{ marginRight: 8, fontSize: 12 }}>· גרסה {APP_VERSION}</span>
      </div>
      <div className="overflow-y-auto docs-scroll" dir="ltr" style={{ margin: "12px 8px 20px 0", padding: "0 12px 0 20px", minHeight: 320 }}>
        <div dir="rtl" className="flex flex-col gap-3">
        {RELEASES.map((r) => {
          const isOpen = open.has(r.date);
          return (
            <div key={r.date} className="rounded" style={{ border: `1px solid ${c.inputBorder}` }}>
              <button
                onClick={() => toggle(r.date)} aria-expanded={isOpen}
                className="w-full h-12 flex items-center justify-between hover:bg-[#f5f6f8] transition-colors rounded"
                style={{ padding: "0 16px", fontSize: 14 }}
              >
                <span>{r.date}</span>
                {isOpen ? <ChevronUp size={20} style={{ color: c.iconGray }} /> : <ChevronDown size={20} style={{ color: c.iconGray }} />}
              </button>
              {isOpen && (
                <div style={{ padding: "0 16px 16px", fontSize: 14, lineHeight: "20px" }}>
                  {r.groups.map((g, gi) => (
                    <div key={g.title} style={{ marginTop: gi ? 12 : 0 }}>
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>{g.title}</div>
                      <ol className="flex flex-col gap-2" style={{ listStyle: "decimal", paddingRight: 20 }}>
                        {g.notes.map((n) => (
                          <li key={n.ticket}>
                            {n.text}
                            <span style={{ marginRight: 4, fontSize: 12, color: c.textLight }}>({n.ticket})</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        </div>
      </div>
    </Popup>
  );
}

/* ── The three items, under the bar's divider ── */
export function SidebarBottom({ isDark, iconCol }: { isDark: boolean; iconCol: string }) {
  const [help, setHelp] = useState(false);
  const helpRef = useRef<HTMLButtonElement>(null);
  const notesRef = useRef<HTMLButtonElement>(null);
  const [notes, setNotes] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const hover = isDark ? "hover:bg-white/5" : "hover:bg-black/5";
  const textBtn = `h-5 flex items-center justify-center rounded transition-colors ${hover}`;
  return (
    <div className="flex flex-col items-center">
      <SideTip label="מדריך ועזרה" isDark={isDark}>
        <button ref={helpRef} onClick={() => { setNotes(false); setHelp(true); }} aria-label="מדריך ועזרה" className={`size-8 flex items-center justify-center rounded transition-colors ${hover}`} style={{ color: help ? c.primary : iconCol }}>
          <HelpCircle size={20} />
        </button>
      </SideTip>
      {/* model and version as short text, one "about the system" block under the "?" (as in /lab) */}
      <div className="flex flex-col items-center" style={{ marginTop: 4, fontFamily: "Figtree, sans-serif", direction: "ltr" }}>
        <div className="relative">
          <SideTip label={MODEL_NAME} isDark={isDark}>
            <button
              onClick={() => setModelOpen((v) => !v)} aria-label={`מודל: ${MODEL_NAME}`} aria-haspopup="menu" aria-expanded={modelOpen}
              className={textBtn} style={{ padding: "0 4px", fontSize: 12, lineHeight: "16px", color: modelOpen ? c.primary : iconCol }}
            >
              {MODEL_SHORT}
            </button>
          </SideTip>
          {modelOpen && (
            <>
              <div className="fixed inset-0 z-[190]" onClick={() => setModelOpen(false)} />
              {/* a real picker even with one model: more models only add rows (Hanna, 2026-12-13) */}
              <div
                role="menu" aria-label="מודל"
                className="absolute z-[200] rounded-lg bg-white"
                style={{ right: 60, bottom: -8, width: 220, padding: 8, direction: "rtl", fontFamily: FONT, boxShadow: "0 4px 16px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.04)" }}
              >
                <div style={{ padding: "4px 8px 8px", fontSize: 12, color: c.textLight }}>מודל</div>
                {MODELS.map((m) => (
                  <button
                    key={m} role="menuitemradio" aria-checked={m === MODEL_NAME}
                    onClick={() => setModelOpen(false)}
                    className="w-full h-8 flex items-center justify-between rounded hover:bg-[#f5f6f8] transition-colors"
                    style={{ padding: "0 8px", fontSize: 14, color: c.text }}
                  >
                    <span style={{ direction: "ltr" }}>{m}</span>
                    {m === MODEL_NAME && <Check size={16} style={{ color: c.primary }} />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <SideTip label="עדכוני גרסה" isDark={isDark}>
          <button
            ref={notesRef} onClick={() => { setHelp(false); setNotes(true); }} aria-label={`גרסה ${APP_VERSION}, עדכוני גרסה`}
            className={textBtn} style={{ padding: "0 4px", fontSize: 10, lineHeight: "16px", color: notes ? c.primary : isDark ? dk.textMuted : c.textLight }}
          >
            v{APP_VERSION}
          </button>
        </SideTip>
      </div>
      {help && <HelpModal anchor={helpRef.current} onClose={() => setHelp(false)} />}
      {notes && <ReleaseNotesModal anchor={notesRef.current} onClose={() => setNotes(false)} />}
    </div>
  );
}
