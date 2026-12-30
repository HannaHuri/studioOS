"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import {
  ArrowUp, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  Check, Clock, Copy, Eye, EyeClosed, FileText, FolderOpen, Globe,
  HelpCircle, Info, Layers, ShieldAlert, Link, Microscope, Minimize2,
  FileDown, FilePlus, Moon, MoreHorizontal, PanelRightClose, Paperclip, Plus, RotateCw, Search, Shield,
  LibraryBig, Split, Sun, ThumbsDown, ThumbsUp, X, Zap, ExternalLink,
  Activity, Folder, ListCheck, Terminal, Send, Equal, Pencil, Trash2, WandSparkles, TriangleAlert, Lock, TextQuote, BookOpen,
  type LucideIcon,
} from "lucide-react";
import { c, dk, RED } from "./theme";
import { Badge, Loader, UseExampleIcon } from "./icons";
import {
  DraftStrip, ProofAnswer, ProofHistoryIcon, Tick, proofKindLabel, proofSteps, proofFiles,
  DRAFT_ACTIONS, COHERENCE_PAGE_LIMIT, NO_KINDS, anyKind, DRAFT_ANSWER, countDocxWords, pagesOf, WORD_LIMIT,
  type ProofKinds, type ProofRun, type RunStep,
} from "./proofread";
import {
  PromptsPanel, PromptLibrary, PromptEditor, PromptRemoved, PromptShare, PromptConfirm, QuestionActions, FolderUsers,
  seedPrompts, fieldsOf, EXAMPLE_FIELD, FIELD_RE, ME, MY_ROLE, type Prompt,
} from "./prompts";
import { partsToText, type CaseDocOption, type PromptPart } from "./complexPrompt";
import { DetailedInline, putDetailedDraft, hasDetailedDraft, type DetailedHandle } from "./detailedQuestion";
import { PromptTablePanel } from "./promptTable";
import { CasePicker } from "./casePicker";
import { SidebarBottom, SideTip } from "./sidebarBottom";
import { FavQuestionsPanel } from "./favQuestions";
import { Bookmark } from "lucide-react";
import { Bot, GripHorizontal, GripVertical, Maximize2, MessageSquare, Star } from "lucide-react";
import { usePathname } from "next/navigation";

// list-sort-descending — not yet published in our installed lucide-react version;
// hand-copied path data from lucide.dev so it renders identically once the icon lands upstream.
function ListSortDescendingIcon({ size = 24, strokeWidth = 2, style }: { size?: number; strokeWidth?: number; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" style={style}>
      <path d="M15 12H3" />
      <path d="M3 5h18" />
      <path d="M9 19H3" />
    </svg>
  );
}

// ── Design tokens ──────────────────────────────────────────────────────────
const FOOTER_HEIGHT = 90; // page-level disclaimer footer — 3 lines at 14px + 20px bottom padding

// c / dk now live in ./theme so the prompt library can use the same values.

function Logo() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/studioOS/logo.png" alt="לוגו" className="h-[23px] w-auto" />;
}

// ── Checkbox ───────────────────────────────────────────────────────────────
function CheckboxBlue({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <div
      onClick={onToggle}
      className="size-4 rounded-[2px] flex-shrink-0 flex items-center justify-center cursor-pointer select-none"
      style={{ backgroundColor: checked ? c.primary : "transparent", border: checked ? "none" : `1px solid ${c.border}` }}
    >
      {checked && (
        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
          <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

// ── Vibe-style icon button ─────────────────────────────────────────────────
function VibeBtn({ onClick, title, active, children }: {
  onClick?: () => void; title?: string; active?: boolean; children: React.ReactNode;
}) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick} title={title}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      className="size-8 flex items-center justify-center rounded-md transition-colors"
      style={{ color: active ? c.primary : c.iconGray, backgroundColor: active ? c.primaryLight : hov ? c.hoverBg : "transparent" }}
    >
      {children}
    </button>
  );
}

// ── Auto tooltip text ──────────────────────────────────────────────────────

// ── Scope selector ────────────────────────────────────────────────────────
type ScopeOption = "תמציתי" | "מורחב" | "מקיף";
const SCOPE_ORDER: ScopeOption[] = ["תמציתי", "מורחב", "מקיף"];
const SCOPE_CONFIG: Record<ScopeOption, { desc: string; Icon: LucideIcon }> = {
  "תמציתי": { desc: "היקף ממוקד, מענה מהיר לרוב השאלות",       Icon: Zap },
  "מורחב":  { desc: "היקף רחב יותר, לשאלות הדורשות הקשר נוסף",  Icon: Layers },
  "מקיף":   { desc: "ההיקף הרחב ביותר, מומלץ לניתוח יסודי", Icon: Microscope },
};
const SCOPE_TOOLTIP = "היקף התוכן מהמסמכים הנבחרים שישולב בתשובה. ככל שההיקף קטן יותר, התשובה מהירה יותר.";

// ── The task menu ───────────────────────────────────────────────────────────
// Beside the input: a basic question by default, a detailed one built in the input itself, and
// below a line "פעולות על מסמך", a side menu of checks that run on an uploaded document, any
// number of them together. The
// agents decide on their own how far a question needs to go, so there is no mode to pick for that.
type QuestionKind = "basic" | "detailed" | "agents" | "direct" | "fast";
type KindRow = { key: QuestionKind; label: string; desc?: string; Icon: LucideIcon; mirror?: boolean };
const QUESTION_KINDS: KindRow[] = [
  { key: "basic", label: "שאלה בסיסית", Icon: MessageSquare },
  { key: "detailed", label: "שאלה מפורטת", Icon: WandSparkles, mirror: true },
];
// The temporary version for development (/mishpat/dev): the earlier answer modes take the
// basic question's place, with no detailed question, and התממה is left out of the checks for now.
const DEV_KINDS: KindRow[] = [
  { key: "agents", label: "סוכנים",   desc: "מענה לבקשות מורכבות על-ידי ניתוח הבקשה ובניית דרך פעולה", Icon: Bot },
  { key: "direct", label: "ישיר", desc: "מענה לבקשות על-ידי שליחת הבקשה ישירות", Icon: Send, mirror: true },
  { key: "fast",   label: "מהיר", desc: "מענה מהיר לבקשות ממוקדות", Icon: Zap },
];
const DEV_MENU_W = 300; // room for the modes' descriptions
const TASK_MENU_W = 240;

type DocItem = { name: string; words: string; summary: string };
type CaseDocType = { name: string; count: string; checked: boolean; items: DocItem[] };
const initialDocs: CaseDocType[] = [
  { name: "כתב תביעה", count: "320K", checked: false, items: [
    { name: "כתב תביעה מתוקן", words: "180K", summary: "התובע טוען שאחרי ארתרוסקופיה בברך ימין במרכז הרפואי קדם (3.3.2021) לא אובחן זיהום במפרק במשך 11 יום, למרות חום וכאבים שדיווח עליהם. בתיקון נוספו הפסדי פנסיה ועזרת צד ג', והסכום עודכן ל-2.4 מיליון ₪." },
    { name: "כתב תביעה מקורי", words: "140K", summary: "הוגש בפברואר 2023 ועסק בשחרור המוקדם מהמחלקה ובבדיקה בחדר המיון ב-9.3.2021. הועמד על 1.6 מיליון ₪, בלי ראשי הנזק שנוספו בהמשך." },
  ] },
  { name: "כתב הגנה", count: "200K", checked: false, items: [
    { name: "כתב הגנה מתוקן", words: "120K", summary: "המרכז הרפואי טוען שהשחרור נעשה לפי הנוהל, שבמיון לא היו סימני זיהום, ושהתובע לא נטל את האנטיביוטיקה כפי שהונחה. טוען לאשם תורם ולהתיישנות הטענות על הסכמה מדעת." },
    { name: "כתב הגנה מקורי", words: "80K", summary: "הכחשה כללית של העובדות, ובקשה לסלק על הסף את התביעה נגד ד\"ר רון שגיא אישית, שכן פעל כעובד המרכז." },
  ] },
  { name: "תצהיר", count: "12.2K", checked: true, items: [
    { name: "תצהיר עדות ראשית — התובע", words: "7.1K", summary: "התובע מתאר חום של 38.5 ביום השחרור, את הפנייה למיון ב-9.3 ואת שלושת הניתוחים שעבר. כיום מתקשה לעמוד זמן רב ואינו יכול לחזור לעבודתו כטכנאי מעליות." },
    { name: "תצהיר עדות — עד מומחה", words: "5.1K", summary: "ד\"ר אלי מזרחי, אורתופד, קובע שבדיקת ספירת דם ו-CRP במיון הייתה מגלה את הזיהום, ושאבחון ב-9.3 היה חוסך שניים מהניתוחים." },
  ] },
  { name: "פרוטוקול", count: "761", checked: false, items: [
    { name: "פרוטוקול קדם משפט", words: "761", summary: "ב-12.6.2024 הוסכם שאין מחלוקת על מועדי הטיפול. נותרו במחלוקת סטנדרט הבדיקה במיון, הקשר הסיבתי ושיעור הנכות. הוחלט למנות מומחה מטעם בית המשפט." },
  ] },
  { name: "עתירה", count: "654", checked: true, items: [
    { name: "עתירה מנהלית", words: "654", summary: "עתירת התובע נגד משרד הבריאות למסירת דוח ועדת הבדיקה שבדקה את האירוע, שהמשרד סירב למסור בטענת חיסיון." },
  ] },
  { name: "בקשה", count: "940", checked: false, items: [
    { name: "בקשה לדחיית מועד דיון", words: "540", summary: "המרכז הרפואי מבקש לדחות את דיון ההוכחות שנקבע ל-19.1.2025, כי ד\"ר שגיא בהשתלמות בחו\"ל עד סוף פברואר. התובע מתנגד בשל הזמן שחלף מאז האירוע." },
    { name: "בקשה לגילוי מסמכים", words: "400", summary: "התובע מבקש את יומן חדר המיון מ-9.3.2021, תוצאות המעבדה שהוזמנו ופרוטוקול השחרור מהמחלקה האורתופדית." },
  ] },
  { name: "חוות דעת", count: "9K", checked: false, items: [
    { name: "חוות דעת מומחה מטעם בית המשפט", words: "6K", summary: "פרופ' נעמה רוזן קובעת נכות צמיתה של 20% בברך ימין ומייחסת מחציתה לעיכוב באבחון. לדעתה הבדיקה במיון לא עמדה בסטנדרט הסביר." },
    { name: "חוות דעת אקטוארית", words: "3K", summary: "הפסד השתכרות לפי שכר של 14,800 ₪ לחודש: כ-310 אלף ₪ לעבר וכ-920 אלף ₪ לעתיד עד גיל 67, ועוד הפסדי פנסיה." },
  ] },
];
// More document types for the main version's documents panel only (Hanna, 2026-12-13): a long list
// like the real system's. Kept out of initialDocs so the detailed question's picker stays as it was.
const one = (name: string, count: string, item: string, summary: string): CaseDocType =>
  ({ name, count, checked: true, items: [{ name: item, words: count, summary }] });
const MORE_DOCS: CaseDocType[] = [
  one("אחר (מהאתר)", "126.3K", "מסמכים שנקלטו מאתר בית המשפט", "מכתבי שחרור מהמחלקה ומהמיון ותכתובת עם המוקד הרפואי של קופת החולים, שנקלטו דרך אתר בית המשפט."),
  one("החלטה", "2.5K", "החלטה בבקשה לגילוי מסמכים", "ב-3.9.2024 הורה בית המשפט למרכז הרפואי למסור את יומן המיון ותוצאות המעבדה בתוך 30 יום. הבקשה ליומני הניתוח נדחתה."),
  one("ייפוי כוח", "523", "ייפוי כוח — ב\"כ התובע", "ייפוי כוח של יעקב אברמוב לעו\"ד מיכל בר ממשרד בר-שחר לייצגו בתביעה."),
  one("כתב תשובה", "94.8K", "כתב תשובה מטעם התובע", "התובע משיב שנטל את האנטיביוטיקה כנדרש (מצורפים אישורי בית המרקחת), ושהתביעה הוגשה בתוך תקופת ההתיישנות."),
  one("רשימת בקשות", "1.6K", "רשימת בקשות פתוחות", "שלוש בקשות פתוחות: דחיית מועד ההוכחות, מינוי מומחה נוסף ותיקון רשימת העדים."),
  one("תגובה", "28.2K", "תגובת הנתבע לבקשה לגילוי מסמכים", "המרכז הרפואי מסכים למסור את יומן המיון, אך מתנגד למסירת יומני הניתוח בשל פרטיות מטופלים אחרים."),
  one("תגובה/תשובה", "16.1K", "תשובת התובע לתגובת הנתבע", "התובע מצמצם את הבקשה ליום הניתוח בלבד ומסכים להשחרת פרטי מטופלים אחרים."),
  one("הודעת עדכון", "1.1K", "הודעת עדכון מטעם הצדדים", "הצדדים מודיעים שהגישור אצל השופט (בדימ') יוסף לוי לא הסתיים בהסכמה, ומבקשים לקבוע מועד הוכחות."),
  one("בקשה בתיק", "171.3K", "בקשה למינוי מומחה נוסף", "המרכז הרפואי מבקש למנות מומחה נוסף בתחום מחלות זיהומיות, בטענה שפרופ' רוזן חרגה מתחום מומחיותה."),
  one("סיכומים", "48.6K", "סיכומים מטעם התובע", "התובע מבקש לאמץ את חוות דעת פרופ' רוזן ולפסוק לו 1.9 מיליון ₪, בניכוי תגמולי המל\"ל."),
  one("מוצגים", "36.4K", "מוצגי התובע", "התיק הרפואי ממרכז קדם, מכתבי שחרור, תלושי שכר לשנים 2019–2021 וקבלות על פיזיותרפיה."),
  one("פסק דין", "18.5K", "פסק דין חלקי", "בית המשפט קובע שהמרכז הרפואי התרשל בבדיקה במיון ב-9.3.2021, ומטיל על התובע אשם תורם של 20% על איחור בחזרה למיון. שאלת הנזק תידון בהמשך."),
];
const PANEL_DOCS: CaseDocType[] = [...initialDocs, ...MORE_DOCS];
// The case's documents as the detailed question's picker offers them, with a page count
// estimated from their length.
const wordsOf = (w: string) => (w.endsWith("K") ? parseFloat(w) * 1000 : parseFloat(w));
// Each also carries its filing date, the AI's title and its case (demo values), so the picker can sort
// by date, show the title under the short name and group by case when the chat is on several.
const DOC_META: Record<string, { iso: string; title: string }> = {
  "כתב תביעה מקורי": { iso: "2024-02-11", title: "תביעה לפיצויים בגין רשלנות רפואית בניתוח ברך" },
  "כתב הגנה מקורי": { iso: "2024-04-02", title: "הכחשת טענות התביעה וטענות מקדמיות להתיישנות" },
  "כתב תביעה מתוקן": { iso: "2024-09-15", title: "תביעה מתוקנת: הוספת ראש נזק של הפסד השתכרות לעתיד" },
  "כתב הגנה מתוקן": { iso: "2024-11-03", title: "הגנה מתוקנת: כפירה בקשר הסיבתי וטענת אשם תורם" },
  "פרוטוקול קדם משפט": { iso: "2025-01-20", title: "קדם משפט: גיבוש הפלוגתאות ומינוי מומחה מטעם בית המשפט" },
  "בקשה לגילוי מסמכים": { iso: "2025-03-08", title: "בקשת התובע לגילוי רשומות רפואיות ויומני ניתוח" },
  "חוות דעת מומחה מטעם בית המשפט": { iso: "2025-06-24", title: "נכות צמיתה של 20% וקשר סיבתי חלקי לניתוח" },
  "חוות דעת אקטוארית": { iso: "2025-08-10", title: "חישוב הפסדי השתכרות ופנסיה לעבר ולעתיד" },
  "תצהיר עדות ראשית — התובע": { iso: "2025-10-05", title: "עדות התובע על הטיפול, הניתוח והשלכותיו" },
  "תצהיר עדות — עד מומחה": { iso: "2025-10-05", title: "עדות מומחה התובע על חריגה מסטנדרט הטיפול" },
  "עתירה מנהלית": { iso: "2025-12-14", title: "עתירה לביטול החלטת הוועדה בשל פגמים בהליך" },
  "בקשה לדחיית מועד דיון": { iso: "2026-05-27", title: "בקשת הנתבע לדחות את הדיון בשל היעדרות מומחה" },
};
const CASE_DOC_OPTIONS: CaseDocOption[] = [
  ...initialDocs.flatMap((t) =>
    t.items.map((d) => ({ type: t.name, name: d.name, pages: pagesOf(wordsOf(d.words)), ...DOC_META[d.name], caseNum: "12345-67-89", caseName: 'יעקב אברמוב נ׳ המרכז הרפואי קדם בע"מ' }))),
  // the second case the chat is open on
  ...[
    { type: "כתב תביעה", name: "כתב תביעה — עזבון", iso: "2025-02-17", title: "תביעת העזבון לתגמולי ביטוח חיים לאחר פטירת המבוטח" },
    { type: "כתב הגנה", name: "כתב הגנה — מגדל", iso: "2025-04-22", title: "דחיית התביעה בטענת אי גילוי מצב רפואי קודם" },
    { type: "בקשה", name: "בקשה לאיחוד דיון", iso: "2025-11-30", title: "בקשה לאחד את הדיון עם תביעת הרשלנות נגד המרכז הרפואי" },
  ].map((d) => ({ ...d, pages: 0, caseNum: "45210-03-24", caseName: 'עזבון אברמוב נ׳ מגדל חברה לביטוח בע"מ' })),
];

// Inner document row (inside an expanded type folder) — hover shows a summary bubble + open-in-new-tab
function DocItemRow({ item, isDark }: { item: DocItem; isDark: boolean }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  return (
    <div
      className="flex items-center justify-between gap-2 py-0.5"
      style={{ paddingRight: "40px", paddingLeft: "20px" }}
      dir="rtl"
      onMouseEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ top: r.top, left: Math.min(window.innerWidth - 268, r.right + 8) }); }}
      onMouseLeave={() => setPos(null)}
    >
      <span className="doc-link text-[13px] truncate" style={{ fontFamily: "Noto Sans Hebrew, sans-serif", color: isDark ? dk.text : c.textGray }} title={item.name}>{item.name}</span>
      <span className="rounded-full px-2 py-px text-[12px] whitespace-nowrap flex-shrink-0" style={{ color: c.text, backgroundColor: isDark ? dk.input : "white", fontFamily: "Figtree, sans-serif" }}>{item.words}</span>
      {pos && (
        <div
          className="fixed z-[300] rounded-lg p-3"
          style={{ top: pos.top, left: pos.left, width: "256px", backgroundColor: isDark ? dk.surface : "white", border: `1px solid ${isDark ? dk.border : c.border}`, boxShadow: "0 6px 24px rgba(0,0,0,0.16)" }}
          dir="rtl"
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="doc-link text-[14px] font-medium truncate" style={{ fontFamily: "Noto Sans Hebrew, sans-serif" }} title={item.name}>{item.name}</span>
            {/* left of the title, arrow pointing left for RTL (Hanna, 2026-12-20) */}
            <button onClick={(e) => e.stopPropagation()} className="size-6 flex items-center justify-center rounded hover:bg-black/5 flex-shrink-0 transition-colors" style={{ color: c.iconGray }} title="פתיחה בחלון חדש"><ExternalLink size={14} style={{ transform: "scaleX(-1)" }} /></button>
          </div>
          <p className="text-[13px] leading-snug" style={{ color: isDark ? dk.text : c.text, fontFamily: "Noto Sans Hebrew, sans-serif" }}>{item.summary}</p>
        </div>
      )}
    </div>
  );
}

// ── Document panel (open) ──────────────────────────────────────────────────
// lines: the main version separates the rows with a thin grey line (Hanna, 2026-12-13)
function DocumentPanelOpen({ isDark, docs, setDocs, lines = false }: { isDark: boolean; docs: CaseDocType[]; setDocs: React.Dispatch<React.SetStateAction<CaseDocType[]>>; lines?: boolean }) {
  const [isCaseOpen, setIsCaseOpen] = useState(true);
  const isAuto = true; // auto document selection is the default (no toggle since 2026-12-21)
  const [allChecked, setAllChecked] = useState(true);
  const caseCardRef = useRef<HTMLDivElement>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [search, setSearch] = useState("");
  const [openType, setOpenType] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false); // temporary "generate summaries" helper (interim phase)

  const q = search.trim();
  const visibleDocs = docs
    .map((d) => {
      const matchItems = q ? d.items.filter((it) => it.name.includes(q) || it.summary.includes(q)) : d.items;
      return { ...d, matchItems, typeMatch: q === "" || d.name.includes(q) || matchItems.length > 0 };
    })
    .filter((d) => d.typeMatch);

  const bg = isDark ? dk.surface : "white";
  const panelBg = isDark ? dk.bg : (isAuto ? c.panelBg : "white");
  const borderCol = isDark ? dk.border : c.border;
  const titleCol = isDark ? dk.textMuted : c.textLight;
  const grayCol = isDark ? dk.textMuted : c.iconGray;
  const lineCol = isDark ? dk.border : "#dcdee8";

  function toggleDoc(name: string) {
    setDocs((p) => p.map((d) => (d.name === name ? { ...d, checked: !d.checked } : d)));
  }
  function toggleAll() {
    const next = !allChecked;
    setAllChecked(next);
    setDocs((p) => p.map((d) => ({ ...d, checked: next })));
  }

  return (
    <div className="h-full flex flex-col overflow-y-auto docs-scroll" style={{ backgroundColor: bg }}>
      {/* Header: title | RotateCw | Search */}
      <div className="flex items-center gap-1 px-3 pt-3 pb-2" dir="rtl">
        <span className="text-[17px] leading-[1.25] flex-1" style={{ color: titleCol, fontFamily: "Noto Sans Hebrew, sans-serif" }}>
          מסמכים
        </span>

        {/* The auto-pick button was removed: auto document selection is the default (Hanna, 2026-12-21) */}
        {/* Temporary helper — generate summaries (interim phase) */}
        <button
          onClick={() => { setGenerating(true); setTimeout(() => setGenerating(false), 1800); }}
          disabled={generating}
          className="size-7 flex items-center justify-center rounded border hover:bg-black/5 transition-colors flex-shrink-0"
          style={{ borderColor: borderCol }}
          title={generating ? "מפיק תקצירים…" : "הפק תקצירים"}
        >
          <Zap size={14} className={generating ? "animate-pulse" : ""} style={{ color: generating ? c.primary : c.iconGray }} />
        </button>

        <button className="size-7 flex items-center justify-center rounded border hover:bg-black/5 transition-colors flex-shrink-0" style={{ borderColor: borderCol }} title="רענון">
          <RotateCw size={14} style={{ color: c.iconGray }} />
        </button>
        <button
          onClick={() => setShowSearch((v) => !v)}
          className="size-7 flex items-center justify-center rounded border hover:bg-black/5 transition-colors flex-shrink-0"
          style={{ borderColor: showSearch ? c.primary : borderCol, backgroundColor: showSearch ? (isDark ? "#22304a" : c.primaryLight) : "transparent" }}
          title="חיפוש"
        >
          <Search size={14} style={{ color: showSearch ? c.primary : c.iconGray }} />
        </button>
      </div>

      {/* Search field — opens below the buttons row */}
      {showSearch && (
        <div className="px-3 pb-2" dir="rtl">
          <div className="relative">
            <Search size={14} className="absolute top-1/2 -translate-y-1/2 pointer-events-none" style={{ right: "10px", color: c.iconGray }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
              placeholder="חיפוש בתקציר המסמך"
              className="w-full h-8 rounded-md text-[13px] outline-none"
              style={{ border: `1px solid ${borderCol}`, backgroundColor: isDark ? dk.input : "white", color: isDark ? dk.text : c.text, paddingRight: "30px", paddingLeft: "10px", fontFamily: "Noto Sans Hebrew, sans-serif" }}
            />
          </div>
        </div>
      )}

      {/* Case box */}
      <div className="mx-3 mb-3" ref={caseCardRef}>
        <div className="rounded-md border overflow-hidden transition-colors" style={{ backgroundColor: panelBg, borderColor: borderCol }}>
          <button className="w-full px-3 py-2.5 text-center relative hover:bg-black/5 transition-colors" dir="rtl" onClick={() => setIsCaseOpen((v) => !v)}>
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: grayCol }}>
              {isCaseOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            </span>
            <p className="text-[15px] leading-[18px]" style={{ color: grayCol, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif" }}>ת&quot;א • 12345-67-89</p>
            <p className="text-[14px] leading-[17px] mx-auto" style={{ color: grayCol, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif", maxWidth: "180px" }}>
              יעקב אברמוב נגד המרכז הרפואי קדם בע&quot;מ
            </p>
          </button>

          {isCaseOpen && (
            <div className="pb-3">
              {/* כל המסמכים */}
              <div className="flex items-center justify-between py-1.5" style={{ paddingRight: "12px", paddingLeft: "12px" }} dir="rtl">
                <div className="flex items-center gap-2">
                  <CheckboxBlue checked={allChecked} onToggle={toggleAll} />
                  <span className="text-[14px] whitespace-nowrap" style={{ color: c.textGray, fontFamily: "Noto Sans Hebrew, sans-serif" }}>כל המסמכים</span>
                </div>
                <div className="bg-white rounded-full px-2 py-px text-[12px]" style={{ color: c.text, fontFamily: "Figtree, sans-serif" }}>855.7K</div>
              </div>

              {/* Type folders — expandable to inner documents */}
              <div className={lines ? "flex flex-col" : "mt-1 flex flex-col gap-1.5"} dir="rtl">
                {visibleDocs.map((doc) => {
                  const open = openType === doc.name || (q !== "" && doc.matchItems.length > 0);
                  return (
                    <div key={doc.name} className="flex flex-col" style={lines ? { borderTop: `1px solid ${lineCol}`, margin: "0 12px", padding: "6px 0" } : undefined}>
                      <div className="flex items-center justify-between" style={lines ? { paddingRight: "8px", paddingLeft: "8px" } : { paddingRight: "20px", paddingLeft: "20px" }}>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span onClick={(e) => e.stopPropagation()}><CheckboxBlue checked={doc.checked} onToggle={() => toggleDoc(doc.name)} /></span>
                          <button onClick={() => setOpenType((o) => (o === doc.name ? null : doc.name))} className="text-[14px] whitespace-nowrap" style={{ color: c.textGray, fontFamily: "Noto Sans Hebrew, sans-serif" }}>{doc.name}</button>
                        </div>
                        <button onClick={() => setOpenType((o) => (o === doc.name ? null : doc.name))} className="flex items-center gap-1" title="פתיחת התיקייה">
                          <ChevronDown size={14} style={{ color: grayCol, transition: "transform 0.15s", transform: open ? "rotate(180deg)" : "none" }} />
                          <div className="bg-white rounded-full px-2 py-px text-[12px] whitespace-nowrap" style={{ color: c.text, fontFamily: "Figtree, sans-serif" }}>{doc.count}</div>
                        </button>
                      </div>
                      {open && (
                        <div className="mt-1 mb-0.5 flex flex-col gap-1">
                          {doc.matchItems.map((it) => (
                            <DocItemRow key={it.name} item={it} isDark={isDark} />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {visibleDocs.length === 0 && (
                  <div className="text-center py-4 text-[13px]" style={{ color: c.textLight, fontFamily: "Noto Sans Hebrew, sans-serif" }}>לא נמצאו מסמכים תואמים</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DocumentPanelClosed({ isDark }: { isDark: boolean }) {
  return (
    <div className="h-full flex flex-col items-center pt-12 gap-3" style={{ backgroundColor: isDark ? dk.surface : "white", borderRight: `1px solid ${isDark ? dk.border : "#e6e9f0"}` }}>
      <FileText size={18} style={{ color: c.iconGray }} />
      <span style={{ color: c.textLight, fontFamily: "Noto Sans Hebrew, sans-serif", fontSize: "13px", writingMode: "vertical-rl", textOrientation: "mixed", transform: "rotate(180deg)", userSelect: "none" }}>
        מסמכים
      </span>
    </div>
  );
}

// ── Dislike feedback modal ─────────────────────────────────────────────────
const REASONS = [
  "תשובה כוללת המצאות",
  "בלבול בין עיקר לטפל",
  "בלבול בין טענות לעובדות",
  "תשובה לא תואמת דוגמא",
  "תשובה חסרה",
  "לא מה ששאלתי",
  "אחר",
];

const MAX_CHARS = 250;

function FeedbackModal({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const isOverLimit = text.length > MAX_CHARS;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.4)" }}
      onClick={onClose}
    >
      <div
        className="rounded-xl flex flex-col gap-5 shadow-2xl relative"
        style={{ backgroundColor: "white", padding: "24px", width: "560px", maxWidth: "calc(100vw - 32px)", direction: "rtl" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* X — absolute top-left corner */}
        <button
          onClick={onClose}
          className="absolute size-8 flex items-center justify-center rounded-md hover:bg-[#f5f6f8] transition-colors"
          style={{ color: c.iconGray, top: "12px", left: "12px" }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
          </svg>
        </button>

        {/* Header */}
        <div>
          <span style={{ fontSize: "16px", fontWeight: 600, color: c.text, fontFamily: "Noto Sans Hebrew, sans-serif" }}>
            מה לא היה מדויק בתשובה?
          </span>
        </div>

        {/* Reason tags */}
        <div className="flex flex-wrap gap-2">
          {REASONS.map((r) => (
            <button
              key={r}
              onClick={() => setSelected(selected === r ? null : r)}
              className="h-8 px-3.5 rounded-full text-[13px] transition-all"
              style={{
                fontFamily: "Noto Sans Hebrew, sans-serif",
                border: `1.5px solid ${selected === r ? c.primary : c.border}`,
                backgroundColor: selected === r ? c.primaryLight : "transparent",
                color: selected === r ? c.primary : c.text,
                fontWeight: selected === r ? 500 : 400,
              }}
            >
              {r}
            </button>
          ))}
        </div>

        {/* Textarea */}
        <div className="flex flex-col gap-1">
          <textarea
            rows={3}
            placeholder="הסבר נוסף (לא חובה)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-lg resize-none outline-none text-[14px] p-3"
            style={{
              border: `1.5px solid ${isOverLimit ? "#d83a52" : c.inputBorder}`,
              direction: "rtl",
              fontFamily: "Noto Sans Hebrew, sans-serif",
              color: c.text,
              transition: "border-color 0.15s ease",
            }}
            onFocus={(e) => { if (!isOverLimit) e.target.style.borderColor = c.primary; }}
            onBlur={(e) => { if (!isOverLimit) e.target.style.borderColor = c.inputBorder; }}
          />
          <div className="flex items-center justify-between" dir="rtl">
            {isOverLimit ? (
              <span style={{ fontSize: "12px", color: "#d83a52", fontFamily: "Noto Sans Hebrew, sans-serif" }}>
                ניתן להזין עד {MAX_CHARS} תווים
              </span>
            ) : (
              <span />
            )}
            <span style={{
              fontSize: "12px",
              fontFamily: "Noto Sans Hebrew, sans-serif",
              color: isOverLimit ? "#d83a52" : c.iconGray,
            }}>
              {text.length}/{MAX_CHARS}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2" dir="ltr">
          <button
            onClick={onClose}
            disabled={isOverLimit}
            className="h-9 rounded-md text-[14px] transition-opacity hover:opacity-90 disabled:cursor-not-allowed"
            style={{
              fontFamily: "Noto Sans Hebrew, sans-serif", width: "88px",
              backgroundColor: isOverLimit ? c.border : c.primary,
              color: "white",
              opacity: isOverLimit ? 1 : undefined,
            }}
          >
            שליחה
          </button>
          <button
            onClick={onClose}
            className="h-9 rounded-md text-[14px] hover:bg-[#f5f6f8] transition-colors"
            style={{ fontFamily: "Noto Sans Hebrew, sans-serif", width: "88px", border: `1.5px solid ${c.border}`, color: c.text }}
          >
            ביטול
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Message action bar ─────────────────────────────────────────────────────
function MessageActions({ isDark, showBadges, onToggleBadges, proof, hasLog, logOpen, onToggleLog, onSaveQuestion, onShareQuestion, rate }: {
  isDark: boolean; showBadges: boolean; onToggleBadges: () => void;
  // set when the question came from someone else's library prompt (2026-11-15, PM's idea)
  rate?: { name: string; myRating: number | null; onRate: (n: number) => void };
  // users looked for sharing after the answer; its title says it's the question that's shared, as a prompt
  onSaveQuestion?: () => void; onShareQuestion?: () => void;
  // Set on a proofreading answer — the finished file is one of the things you can do with
  // this answer, so it sits with copy and retry rather than inside the answer.
  proof?: ProofRun;
  // Every run keeps its step list, so it can be reopened long after it finished.
  hasLog?: boolean; logOpen?: boolean; onToggleLog?: () => void;
}) {
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);
  const [copied, setCopied] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  const handleCopy = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const handleUp = () => setFeedback((f) => (f === "up" ? null : "up"));
  const handleDown = () =>
    setFeedback((f) => {
      if (f === "down") return null;
      setShowFeedback(true);
      return "down";
    });

  return (
    <>
      <div ref={rowRef} className="flex items-center mt-3" style={{ gap: "2px" }} dir="ltr">
        <VibeBtn title={copied ? "הועתק" : "העתק"} onClick={handleCopy}>
          {copied ? <Check size={18} /> : <Copy size={18} />}
        </VibeBtn>
        <VibeBtn title="תשובה טובה" onClick={handleUp}>
          <ThumbsUp size={18} fill={feedback === "up" ? c.iconGray : "none"} />
        </VibeBtn>
        <VibeBtn title="תשובה לא טובה" onClick={handleDown}>
          <ThumbsDown size={18} fill={feedback === "down" ? c.iconGray : "none"} />
        </VibeBtn>
        {/* New, so it stays out in the row where people will notice it */}
        <RowMenu
          title="הורדה לוורד"
          trigger={<FileDown size={18} />}
          items={[
            { label: "התשובה הזו", onClick: () => downloadWord("answer", rowRef.current) },
            { label: "כל השיחה", onClick: () => downloadWord("conversation", rowRef.current) },
          ]}
          heading="הורדה לוורד"
        />
        {/* sharing the question as a prompt, after the Word download — users looked for it here (2026-11-08) */}
        {onShareQuestion && (
          <VibeBtn title="שיתוף הפרומפט במאגר" onClick={onShareQuestion}>
            <FolderUsers size={18} />
          </VibeBtn>
        )}
        {/* A check's answer cites nothing — no sources, no citation badges (for now) */}
        {!proof && <SourcesBtn isDark={isDark} />}
        {/* Everything used less often */}
        <RowMenu
          title="עוד"
          trigger={<MoreHorizontal size={18} />}
          items={[
            { label: "נסה שוב", Icon: RotateCw },
            { label: "המשך בשיחה חדשה", Icon: Split, iconRotate: 90 },
            ...(proof ? [] : [{ label: showBadges ? "הסתר ציטוטים" : "הצג ציטוטים", Icon: showBadges ? EyeClosed : Eye, onClick: onToggleBadges }]),
            ...(hasLog ? [{ label: logOpen ? "הסתר את מהלך העבודה" : "הצג את מהלך העבודה", Icon: ListCheck, onClick: onToggleLog }] : []),
          ]}
        />

        {/* the finished file(s), at the far end of the row — where the answer's text begins.
            התממה comes back as its own clean copy, so a run with it can hand back two. */}
        {proof && (
          <>
            <div className="flex-1" />
            <div className="flex items-center gap-4">
            {proofFiles(proof).map((f) => (
              <a
                key={f.url}
                href={f.url}
                download={f.name}
                // The host serves the file with its own name in Content-Disposition, which beats the
                // download attribute — so fetch it and save it from a blob, which carries no header.
                onClick={async (e) => {
                  e.preventDefault();
                  const blob = await (await fetch(f.url)).blob();
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = f.name;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                title={f.note}
                className="flex items-center h-8 px-1 rounded-md transition-colors hover:underline"
                style={{ color: c.primary, fontFamily: "Noto Sans Hebrew, sans-serif", fontSize: "13px" }}
                dir="rtl"
              >
                {f.label}
              </a>
            ))}
            </div>
          </>
        )}
        {!proof && rate && <><div className="flex-1" /><RateLine isDark={isDark} {...rate} /></>}
      </div>
      {showFeedback && <FeedbackModal onClose={() => setShowFeedback(false)} />}
    </>
  );
}

// "Rate this prompt", at the row's right end, opposite the answer's actions. Shown once per prompt:
// after rating it thanks and keeps the stars; a prompt already rated earlier gets no line.
function RateLine({ isDark, name, myRating, onRate }: { isDark: boolean; name: string; myRating: number | null; onRate: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const [justRated, setJustRated] = useState(false);
  if (myRating !== null && !justRated) return null;
  const on = isDark ? dk.textMuted : c.iconGray;
  const off = isDark ? dk.textMuted : c.textLight;
  const shown = justRated ? myRating ?? 0 : hover;
  return (
    <div data-rate className="flex items-center min-w-0" dir="rtl" style={{ gap: 8, fontFamily: "Noto Sans Hebrew, sans-serif", fontSize: 13, color: off }}>
      {justRated ? <span className="whitespace-nowrap">תודה, הדירוג נשמר</span> : (
        <span className="flex min-w-0 whitespace-nowrap" title={name}>
          אפשר לדרג את הפרומפט&nbsp;&quot;<span className="truncate" style={{ maxWidth: 220 }}>{name}</span>&quot;
        </span>
      )}
      <span className="flex shrink-0" style={{ gap: 2 }} onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} disabled={justRated} onMouseEnter={() => !justRated && setHover(n)}
            onClick={() => { setJustRated(true); onRate(n); }} className="p-0.5" style={{ cursor: justRated ? "default" : "pointer" }}
            title={justRated ? undefined : `${n} מתוך 5`}>
            <Star size={14} strokeWidth={1.8} style={{ color: n <= shown ? on : off, opacity: n <= shown ? 1 : 0.55 }} fill={n <= shown ? on : "none"} />
          </button>
        ))}
      </span>
    </div>
  );
}

// ── Word export ────────────────────────────────────────────────────────────
// Word opens an HTML document saved as .doc, so the prototype needs no docx library.
// It reads the thread straight from the page: questions carry data-chat-q, answers data-chat-a.
function chatHtml(el: Element, tag: "h3" | "div") {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("button, svg").forEach((n) => n.remove()); // citation badges, icons
  clone.querySelectorAll("[style]").forEach((n) => n.removeAttribute("style"));
  return `<${tag}>${clone.innerHTML}</${tag}>`;
}

function downloadWord(scope: "answer" | "conversation", row: HTMLElement | null) {
  if (!row) return;
  let parts: string[];
  if (scope === "answer") {
    const turn = row.closest("[data-chat-turn]");
    const q = turn?.querySelector("[data-chat-q]");
    const a = turn?.querySelector("[data-chat-a]");
    parts = [q && chatHtml(q, "h3"), a && chatHtml(a, "div")].filter(Boolean) as string[];
  } else {
    parts = Array.from(document.querySelectorAll("[data-chat-q], [data-chat-a]")).map((n) =>
      chatHtml(n, n.hasAttribute("data-chat-q") ? "h3" : "div"));
  }
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{direction:rtl;font-family:Arial,sans-serif;font-size:12pt}h3{font-size:13pt;color:#1e3a8a;margin-top:18pt}</style></head><body dir="rtl">${parts.join("")}</body></html>`;
  const url = URL.createObjectURL(new Blob(["﻿", html], { type: "application/msword" }));
  const a = document.createElement("a");
  a.href = url;
  // Slashes can't go in a file name, so the date is written with dots: 05.10.2026
  const d = new Date();
  const date = [d.getDate(), d.getMonth() + 1].map((n) => String(n).padStart(2, "0")).join(".") + "." + d.getFullYear();
  a.download = `${scope === "answer" ? "תשובה" : "שיחה"} - ${date} - נט המשפט.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Small menu off an icon in the answer's row ─────────────────────────────
// Fixed-positioned so the scrolling thread can't clip it; opens upward when the
// answer sits too close to the input box.
type RowMenuItem = { label: string; Icon?: LucideIcon; iconRotate?: number; onClick?: () => void };
function RowMenu({ title, trigger, items, heading }: {
  title: string; trigger: React.ReactNode; items: RowMenuItem[]; heading?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const btnRef = useRef<HTMLDivElement>(null);
  const toggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const roomBelow = window.innerHeight - r.bottom;
      setPos(roomBelow > 220 ? { left: r.left, top: r.bottom + 4 } : { left: r.left, bottom: window.innerHeight - r.top + 4 });
    }
    setOpen((v) => !v);
  };
  return (
    <div ref={btnRef}>
      <VibeBtn title={open ? undefined : title} onClick={toggle} active={open}>{trigger}</VibeBtn>
      {open && pos && (
        <>
          <div className="fixed inset-0 z-[190]" onClick={() => setOpen(false)} />
          <div
            className="fixed z-[200] py-1 rounded-lg"
            style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: 190, backgroundColor: "white", boxShadow: "0 8px 28px rgba(0,0,0,0.18)" }}
            dir="rtl"
          >
            {heading && (
              <div className="px-3 pt-1.5 pb-1 text-[12px]" style={{ color: c.textLight, fontFamily: "Noto Sans Hebrew, sans-serif" }}>{heading}</div>
            )}
            {items.map(({ label, Icon, iconRotate, onClick }) => (
              <button
                key={label}
                onClick={() => { onClick?.(); setOpen(false); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-[14px] text-right transition-colors"
                style={{ color: c.text, fontFamily: "Noto Sans Hebrew, sans-serif" }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = c.hoverBg)}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                {Icon && <Icon size={16} style={{ color: c.iconGray, flexShrink: 0, transform: iconRotate ? `rotate(${iconRotate}deg)` : undefined }} />}
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SourcesBtn({ isDark }: { isDark: boolean }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      title="לבדיקת מקורות התשובה"
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      className="flex items-center gap-1.5 h-8 px-2.5 rounded-md transition-colors"
      style={{
        color: c.iconGray,
        backgroundColor: hov ? c.hoverBg : "transparent",
        fontFamily: "Noto Sans Hebrew, sans-serif",
        fontSize: "13px",
      }}
    >
      <Link size={18} />
      <span>מקורות</span>
    </button>
  );
}

// ── "Thinking" dots — Gemini-style: solid grey balls bouncing in scale, never fading — shown next to the step in progress ──
function AgentEllipsis({ marginInlineStart = 10 }: { marginInlineStart?: number }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1" style={{ marginInlineStart }}>
      {[0, 1, 2].map(i => (
        <span
          key={i}
          className="inline-block rounded-full flex-shrink-0"
          style={{
            width: 6,
            height: 6,
            backgroundColor: c.iconGray,
            animation: `agentDotBounce 1.5s ease-in-out ${i * 0.22}s infinite`,
          }}
        />
      ))}
    </span>
  );
}

// ── Chat area ──────────────────────────────────────────────────────────────
// logSteps is what the run walked through — kept on the message so the log can be
// reopened after the run is long over.
// withDraft marks a question asked while the conversation had a draft.
type Message = {
  q: string; isFirst: boolean; agent?: boolean; proof?: ProofRun; logSteps?: RunStep[];
  withDraft?: boolean;
  promptId?: string; // the library prompt the question was sent from, for the rating line under its answer
};

// Agent-mode progress steps — dev team: replace the fixed timer with real step transitions from the backend
const PENDING_GRAY = "#b6c0cf"; // lighter than c.textLight — for steps that haven't started yet
// altText/altIcon swap a step label in place instead of adding a second row.
// A right-to-left textarea puts its scrollbar on the left. Laid out left-to-right, the bar moves to
// the right, and plaintext lets each paragraph take its own direction from its first letter, so
// Hebrew still reads and wraps right-to-left; text-align keeps it on the right.
// The bar sits 8px further out, in the box's own padding, with 8px between it and the text; the text
// itself stays where it was.
const RTL_RIGHT_SCROLL = { direction: "ltr", unicodeBidi: "plaintext", textAlign: "right", marginRight: "-8px", paddingRight: "8px", width: "calc(100% + 8px)" } as const;

const AGENT_STEPS: RunStep[] = [
  { Icon: Search, text: "בודק את נתוני התיק" },
  {
    Icon: ListSortDescendingIcon, text: "מגבש תכנית עבודה למענה",
    altIcon: Activity, altText: "מנתח את מורכבות הבקשה",
    subText: "הבקשה תטופל כמשימה אחת מרוכזת",
  },
  { Icon: Folder, text: "מאתר מידע רלוונטי בתיק" },
  { Icon: Terminal, text: "מעבד את הנתונים, זה עשוי לקחת רגע" },
  { Icon: Send, text: "מכין את התשובה הסופית" },
];
// Each sentence with the citations that follow it
const AGENT_ANSWER: [string, number[]][] = [
  ["בבדיקת התיעוד שהוגש עד כה בתיק, קיימים שני תצהירים התומכים בגרסת התובע, וחוות דעת מומחה מטעם הנתבע המערערת על חלק מהממצאים.", [1, 2, 3]],
  ["מומלץ להשלים בירור לגבי הפער בין חוות הדעת לפני הדיון.", [4]],
];

function ChatArea({ dev, lite, isDark, conversationKey, inUseName, onClearInUse, insert, onSaveQuestion, onShareQuestion, onProofDone, onSaveDetailed, loadDetailed, rateInfo, onRatePrompt }: {
  dev?: boolean; // the temporary version for development, at /mishpat/dev
  lite?: boolean; // the reduced first version for development, at /mishpat/v1: no detailed question
  isDark: boolean; conversationKey: number; inUseName?: string | null; onClearInUse?: () => void;
  insert?: { text: string; n: number; promptId?: string; userNotes?: string };
  onSaveQuestion?: (q: string) => void;
  onShareQuestion?: (q: string) => void;
  onProofDone: (title: string) => void;
  onSaveDetailed?: (pr: Prompt, share?: { anon: boolean; copy: Prompt }) => void; // a detailed question kept with "שמירה בספרייה שלי"
  // a detailed prompt from the library, opened in the detailed question to be checked before it's sent
  loadDetailed?: { parts: PromptPart[]; guidelines: string; n: number; promptId?: string; userNotes?: string };
  // a library prompt's name and the user's rating, for the "rate this prompt" line under an answer
  rateInfo?: (id: string) => { name: string; myRating: number | null } | null;
  onRatePrompt?: (id: string, n: number) => void;
}) {
  const [showBadges, setShowBadges] = useState(true);
  const [citCollapsed, setCitCollapsed] = useState(true);
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { q: "מהי מוכנות התיק לדיון הקרוב?", isFirst: true },
  ]);
  const [scope, setScope]         = useState<ScopeOption>("תמציתי");
  const [scopeOpen, setScopeOpen] = useState(false);
  const scopeBtnRef = useRef<HTMLButtonElement>(null);
  const [scopePos, setScopePos]   = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const [sendPressed, setSendPressed] = useState(false);
  // A prompt's [fields] are filled in right here in the question line. A send with some still
  // standing is held once, with a quiet line under the text rather than a window; this is the
  // list it was held on, for a basic or a detailed question alike.
  const [held, setHeld] = useState<{ detailed: boolean; fields: string[] } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null); // messages container — auto-scrolled to bottom as agent-step rows appear
  // A prompt chosen in the library lands here. The counter is what makes it fire, so choosing
  // the same prompt twice still works, and mounting doesn't overwrite what the user typed.
  const insertN = useRef(0);
  // A prompt is several lines long, so the question line grows to hold it rather than hiding
  // most of it behind a caret. It grows to a ceiling and scrolls past it, so the conversation
  // above never disappears behind the input.
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // What sending does: a basic question, the detailed one built in the input, or the ticked checks on the document.
  const kinds = dev ? DEV_KINDS : lite ? QUESTION_KINDS.filter((k) => k.key !== "detailed") : QUESTION_KINDS;
  const actions = dev ? DRAFT_ACTIONS.filter((a) => a.key !== "anon") : DRAFT_ACTIONS;
  const baseKind: QuestionKind = dev ? "agents" : "basic"; // what the menu falls back to
  const [qKind, setQKind] = useState<QuestionKind>(baseKind);
  const detailedOpen = qKind === "detailed";
  const detailedRef = useRef<DetailedHandle>(null);
  // the document checks ticked in the menu; with any ticked, sending runs them on the document
  const [picked, setPicked] = useState<ProofKinds>(NO_KINDS);
  const docMode = anyKind(picked);
  const [taskOpen, setTaskOpen] = useState(false);
  const [checksHelp, setChecksHelp] = useState<{ top: number; right: number } | null>(null); // what the document actions do
  const taskBtnRef = useRef<HTMLButtonElement>(null);
  const [taskPos, setTaskPos] = useState<{ top?: number; bottom?: number; right: number; maxHeight: number } | null>(null);
  const [agentRunning, setAgentRunning] = useState(false);
  const [agentStep, setAgentStep] = useState(0);
  const [agentSub, setAgentSub] = useState(false); // static sub-phase within a step (e.g. a concluding line) — not a new step, doesn't advance the counter
  const [agentIntro, setAgentIntro] = useState(false); // brief "thinking" beat (dots only) before anything else appears
  const [revealedSteps, setRevealedSteps] = useState(0); // step rows reveal one at a time before "thinking" starts again
  // ── The conversation's draft ── (one per conversation; once embedded it can't be removed)
  const [draft, setDraft] = useState<{ name: string; size: number; words: number | null; url: string } | null>(null);
  // A file over the word limit isn't taken in; a toast above the disclaimer says why, and stays until it's closed
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadTip, setUploadTip] = useState(false); // the upload icon's own tooltip
  // Each action runs once per conversation — separately, so a הגהה now leaves בדיקת עקיבות for later
  const [usedChecks, setUsedChecks] = useState<ProofKinds>(NO_KINDS);
  // a wrong upload can be taken back until the draft is used — by a check, or by a question asked with it
  const draftRemovable = !anyKind(usedChecks) && !messages.some((m) => m.withDraft);
  // The file being read in, before it becomes the draft: its strip shows the loader meanwhile
  const [uploading, setUploading] = useState<string | null>(null);
  // In the development version a document is only for checks for now: free questions about it
  // can't be handled yet, so the question line and the answer modes wait until a check has run.
  const docLocked = !!dev && (!!uploading || (!!draft && !anyKind(usedChecks)));
  // Nothing to send yet: checks ticked with no document in, or a locked line with no check ticked
  // Word count for the question line (users can send up to 10,000 words), in every version.
  // Not in the detailed question, which has no such limit.
  const inputWords = countWords(inputText);
  const wordsOver = !detailedOpen && !docMode && inputWords > CHAT_WORD_LIMIT;
  const sendOff = !!uploading || (docMode && !draft) || (docLocked && !docMode) || wordsOver;
  const [proofRun, setProofRun] = useState<ProofRun | null>(null); // set while a check is the thing running
  const [openLog, setOpenLog] = useState<number | null>(null); // which message has its step log open
  const fileRef = useRef<HTMLInputElement>(null);
  // The tracker walks whichever list belongs to the run in progress.
  const activeSteps = proofRun ? proofSteps(proofRun.kinds) : AGENT_STEPS;
  const stepsReady = revealedSteps >= activeSteps.length; // every row is on screen
  const [dotsReady, setDotsReady] = useState(false); // a beat after stepsReady — the current step resumes "thinking" (dots) and progressing

  // A run ends here whichever kind it was, so the finished-notification and the history
  // entry have one place to hang off. Declared above the timer chain that calls it.
  function finishRun() {
    setAgentRunning(false);
    if (!proofRun) return;
    onProofDone(`${proofKindLabel(proofRun.kinds)} — ${proofRun.fileName}`);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification("נט המשפט", { body: "התשובה לשאלתך מוכנה", icon: "/studioOS/logo.png" });
      } catch { /* some browsers only allow notifications from a service worker */ }
    }
  }

  useEffect(() => {
    if (!agentRunning || !agentIntro) return;
    const t = setTimeout(() => setAgentIntro(false), 1400);
    return () => clearTimeout(t);
  }, [agentRunning, agentIntro]);

  useEffect(() => {
    if (!agentRunning || !stepsReady) { setDotsReady(false); return; }
    const t = setTimeout(() => setDotsReady(true), 1100);
    return () => clearTimeout(t);
  }, [agentRunning, stepsReady]);

  // Stagger the rows in — one line, a beat, the next line, etc. — instead of dropping the whole list at once.
  // The pause after the very first row is a bit longer than the rest, so it doesn't feel like the list dumps in right behind it.
  useEffect(() => {
    if (!agentRunning || agentIntro || stepsReady) return;
    const delay = revealedSteps === 1 ? 650 : 350;
    const t = setTimeout(() => setRevealedSteps((n) => n + 1), delay);
    return () => clearTimeout(t);
  }, [agentRunning, agentIntro, stepsReady, revealedSteps]);

  // Keep the growing step list in view — scroll the conversation down as each row/answer lands.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [revealedSteps, agentStep, agentSub, agentIntro, agentRunning, messages]);

  // Demo-only timer chain (dev team: drive this from real step-completion events instead of a fixed delay).
  useEffect(() => {
    if (!agentRunning || !dotsReady) return;
    const step = activeSteps[agentStep];
    if (agentSub) {
      const t = setTimeout(() => {
        if (agentStep < activeSteps.length - 1) { setAgentStep((s) => s + 1); setAgentSub(false); }
        else finishRun();
      }, 2800);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      if (step.subText) { setAgentSub(true); return; } // hold on a static sub-line before advancing
      if (agentStep < activeSteps.length - 1) setAgentStep((s) => s + 1);
      else finishRun(); // last step done — reveal the final answer
    }, 3200);
    return () => clearTimeout(t);
  }, [agentRunning, agentStep, agentSub, dotsReady]);

  function handleScopeToggle() {
    if (!scopeOpen && scopeBtnRef.current) {
      const r = scopeBtnRef.current.getBoundingClientRect();
      const rightEdge = window.innerWidth - r.right;
      // Empty state (input in center) → open downward; normal state (input at bottom) → open upward
      if (isEmpty) {
        setScopePos({ top: r.bottom + 4, right: rightEdge });
      } else {
        setScopePos({ bottom: window.innerHeight - r.top + 4, right: rightEdge });
      }
    }
    setScopeOpen(v => !v);
  }

  // Opens downward from the empty screen, where the input sits mid-page with room below it;
  // mid-conversation the input is at the bottom, so there it opens upward. Kept inside the screen.
  function handleTaskToggle() {
    if (!taskOpen && taskBtnRef.current) {
      const r = taskBtnRef.current.getBoundingClientRect();
      const right = Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - (dev ? DEV_MENU_W : TASK_MENU_W) - 8));
      // on a short screen the side it would normally open to may not hold it, so it takes the roomier side
      const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
      const need = dev ? 340 : 260;
      const down = isEmpty && below >= 400 || (above < need && below > above);
      const all = window.innerHeight - 16;
      // and when neither side holds it whole, it stays whole and lies over the input instead of cutting off options
      if ((down ? below : above) < need) setTaskPos(down ? { bottom: 8, right, maxHeight: all } : { top: 8, right, maxHeight: all });
      else setTaskPos(down ? { top: r.bottom + 4, right, maxHeight: below } : { bottom: window.innerHeight - r.top + 4, right, maxHeight: above });
    }
    setTaskOpen((v) => !v);
  }

  useEffect(() => {
    setShowBadges(true);
    setCitCollapsed(true);
    setInputText("");
    setMessages([]);          // start fresh — empty state
    setOpenLog(null);
    setAgentRunning(false);   // a fresh conversation shouldn't inherit an in-progress run (send button stayed a stop button otherwise)
    setDraft(null);
    setUploadError(null);
    setTaskOpen(false);
    setChecksHelp(null);
    setQKind(baseKind);
    setHeld(null);
    setPicked(NO_KINDS);
    setUsedChecks(NO_KINDS);
    setProofRun(null);
    setAgentStep(0);
    setAgentSub(false);
    setAgentIntro(false);
    setRevealedSteps(0);
  }, [conversationKey]);

  const isEmpty = messages.length === 0;
  const bg = isDark ? dk.bg : "white";
  const textCol = isDark ? dk.text : c.text;


  // A basic question is answered straight away; a deep or detailed one goes through the agents' steps.
  // The library prompt that's in the question line now (set when one is put there, dropped once
  // it's sent or the line is emptied), so its answer can ask for a rating.
  const fromPrompt = useRef<string | null>(null);
  // a shared prompt's notes for its users: a grey line under the input while the prompt is there,
  // never sent — and never in the table's hover, which stays for the prompt itself
  const [promptNotes, setPromptNotes] = useState<string | null>(null);
  useEffect(() => { if (!inputText && qKind !== "detailed") fromPrompt.current = null; }, [inputText, qKind]);
  // emptied, the line goes with the prompt (read here rather than cleared in the effect above)
  const notesShown = promptNotes && (inputText || qKind === "detailed") ? promptNotes : null;
  function ask(q: string, agent: boolean) {
    // once a draft is in the conversation it is part of every question's context
    const withDraft = !!draft;
    const promptId = fromPrompt.current ?? undefined;
    fromPrompt.current = null;
    setPromptNotes(null);
    setMessages((prev) => [...prev, { q, isFirst: prev.length === 0, agent, logSteps: agent ? AGENT_STEPS : undefined, withDraft, promptId }]);
    if (agent) { setAgentStep(0); setAgentSub(false); setRevealedSteps(0); setAgentIntro(true); setAgentRunning(true); }
  }

  // Selects the first [field] at or after `from` (wrapping round), so typing replaces it
  function selectField(from: number) {
    const el = inputRef.current;
    if (!el) return;
    const all = [...el.value.matchAll(FIELD_RE)];
    const m = all.find((x) => x.index! >= from) ?? all[0];
    if (!m) return;
    el.focus();
    el.setSelectionRange(m.index!, m.index! + m[0].length);
  }
  const fieldsWarn = held && held.detailed === detailedOpen ? held.fields : null; // only for the kind it was held on
  const fieldsLeft = detailedOpen ? (fieldsWarn ?? []) : fieldsOf(inputText);

  function handleSend(force?: boolean) {
    if (detailedOpen) { detailedRef.current?.send(force); return; }
    // With checks ticked, sending runs them on the document — and with no document yet, it asks for one.
    if (sendOff) return;
    if (docMode) {
      const kinds: ProofKinds = { lang: picked.lang && !usedChecks.lang, coherence: picked.coherence && !usedChecks.coherence, anon: picked.anon && !usedChecks.anon };
      setPicked(NO_KINDS);
      if (anyKind(kinds)) handleRunActions(kinds);
      return;
    }
    if (docLocked || !inputText.trim()) return;
    if (fieldsLeft.length && !force) { setHeld({ detailed: false, fields: fieldsLeft }); selectField(0); return; }
    // ישיר and מהיר answer straight away; everything else goes through the agents' steps
    ask(inputText.trim(), qKind !== "direct" && qKind !== "fast");
    setInputText("");
    setHeld(null);
  }

  // A detailed question goes into the conversation as its parts, written out
  function sendDetailed(parts: PromptPart[], guidelines: string) {
    setQKind(baseKind);
    setHeld(null);
    ask(partsToText(parts, guidelines), true);
  }

  function handleStop() {
    setAgentRunning(false);
  }

  // ── The draft's actions ───────────────────────────────────────────────
  // Whatever was ticked in the dialog runs at once, together, as one answer in the conversation.
  function handleRunActions(kinds: ProofKinds) {
    if (!draft) return;
    // Asking here rather than on load: the click is the user gesture Chrome wants, and it's
    // the first moment a notification is actually about to be useful.
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    const run: ProofRun = { fileName: draft.name, kinds };
    setMessages((prev) => [...prev, { q: proofKindLabel(run.kinds), isFirst: prev.length === 0, proof: run, logSteps: proofSteps(run.kinds) }]);
    setUsedChecks((u) => ({ lang: u.lang || kinds.lang, coherence: u.coherence || kinds.coherence, anon: u.anon || kinds.anon }));
    setProofRun(run);
    setAgentStep(0); setAgentSub(false); setRevealedSteps(0); setAgentIntro(true); setAgentRunning(true);
  }



  // Live step-tracker — all steps stay visible at once, each row's icon/color reflects its own status
  // (done / in-progress / pending) as agentStep advances.
  function renderAgentProgress() {
    if (agentIntro) {
      return (
        <div dir="rtl" style={{ marginTop: "8px" }}>
          <AgentEllipsis marginInlineStart={0} />
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-2.5" dir="rtl" style={{ marginTop: "8px" }}>
        {activeSteps.slice(0, revealedSteps).map((step, i) => {
          const done = i < agentStep;
          const isCurrent = i === agentStep;
          // The "alt" phase (in-place swap) only applies while the step is actively being worked — once
          // it's done, the label reverts to the primary step name (that's the one that "really" happened).
          const inAlt = isCurrent && agentSub;
          const displayText = inAlt && step.altText ? step.altText : step.text;
          // Once the "one-part answer" note has appeared, it stays — it doesn't ride along with agentSub anymore.
          const subRevealed = !!step.subText && (done || (isCurrent && agentSub));
          const Icon = done ? Check : inAlt && step.altIcon ? step.altIcon : step.Icon;
          // Icons stay put and grey for current/pending — only the trailing dots signal what's active.
          // Pending (not-yet-started) rows use a lighter grey than the current row, so it reads as "further away".
          const color = done ? "#00854d" : isCurrent ? c.textLight : PENDING_GRAY;
          return (
            <div key={i} className="flex items-center gap-1.5" style={{ animation: "agentRowIn 0.25s ease-out" }}>
              <Icon size={17} strokeWidth={done ? 2.3 : 1.8} style={{ color, flexShrink: 0 }} />
              <span
                className="text-[14px]"
                style={{
                  color: isCurrent || done ? c.textGray : PENDING_GRAY,
                  fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif",
                }}
              >
                {displayText}
                {isCurrent && dotsReady && <AgentEllipsis />}
                {subRevealed && (
                  <span className="text-[12.5px] italic" style={{ color: c.textLight }}>
                    {" "}— {step.subText}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  const selectPending = useRef(false);
  useEffect(() => {
    if (!insert || insert.n === insertN.current) return;
    insertN.current = insert.n;
    if (docLocked) return; // the question line is closed while the document waits for a check
    setInputText(insert.text);
    fromPrompt.current = insert.promptId ?? null;
    setPromptNotes(insert.userNotes ?? null);
    setHeld(null);
    setQKind(baseKind); // a prompt's text goes in the question line, so a detailed question open steps aside
    selectPending.current = true; // once the text is in, its first field is selected to type over
  }, [insert]);
  useEffect(() => {
    if (!selectPending.current) return;
    selectPending.current = false;
    const id = requestAnimationFrame(() => selectField(0));
    return () => cancelAnimationFrame(id);
  }, [inputText]);

  // picking an example in the panel fills a [דוגמה] waiting in the question line
  const [seenInUse, setSeenInUse] = useState(inUseName);
  if (inUseName !== seenInUse) {
    setSeenInUse(inUseName);
    if (inUseName) setInputText((t) => t.replaceAll(`[${EXAMPLE_FIELD}]`, inUseName));
  }

  // A library prompt's parts take the detailed question's place, so the editor opens on them afresh
  const loadN = useRef(0);
  const [detailedKey, setDetailedKey] = useState(0);
  useEffect(() => {
    if (!loadDetailed || loadDetailed.n === loadN.current) return;
    loadN.current = loadDetailed.n;
    putDetailedDraft(loadDetailed.parts, loadDetailed.guidelines);
    fromPrompt.current = loadDetailed.promptId ?? null;
    setPromptNotes(loadDetailed.userNotes ?? null);
    setDetailedKey((k) => k + 1);
    setPicked(NO_KINDS);
    setQKind("detailed");
  }, [loadDetailed]);

  // The question field grows with its text. Mid-conversation it stops at half the window, so the
  // latest answer stays in view; at the start of a conversation there is nothing above it to keep,
  // so it may grow nearly to the top. Past the cap it scrolls inside.
  // The corner button opens it to (almost) the full height for long writing, and closes it back.
  const [inputExpanded, setInputExpanded] = useState(false);
  const [inputLong, setInputLong] = useState(false);          // 5+ lines: the start greeting folds away
  const [inputMulti, setInputMulti] = useState(false);        // 2+ lines: the expand button shows (as in ChatGPT, and the PM's spec)
  const [winH, setWinH] = useState(800);
  useEffect(() => {
    const on = () => setWinH(window.innerHeight);
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const growCap = Math.max(220, Math.round(winH * 0.5 / 4) * 4);
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";                                // measure from scratch, so it shrinks too
      setInputLong(!!inputText && el.scrollHeight > 96);
      setInputMulti(!!inputText && el.scrollHeight > 24);
      if (inputExpanded) { el.style.height = ""; return; }     // in the big window it fills the window
      // An empty field is one line by definition — measuring it can read a stretched box before
      // the first layout settles, and the field would open at its full height for no text at all.
      el.style.height = inputText ? `${Math.min(el.scrollHeight, growCap)}px` : "24px";
    };
    fit();
    const id = requestAnimationFrame(fit);                     // once more, after layout has settled
    return () => cancelAnimationFrame(id);
  }, [inputText, isEmpty, messages.length, inputExpanded, growCap]);
  // sending, or clearing the field, closes the big editor
  useEffect(() => { if (!inputText) setInputExpanded(false); }, [inputText]);
  // a detailed question has its own editor, so the big window gives way to it
  useEffect(() => { if (detailedOpen) setInputExpanded(false); }, [detailedOpen]);
  // The big window is the same input box, lifted over the page: the same field, menu, upload and
  // send, so everything works in both. A spacer keeps its place below so the page doesn't jump.
  const inputBoxRef = useRef<HTMLDivElement>(null);
  const [casePickOpen, setCasePickOpen] = useState(false);
  const [inputBoxH, setInputBoxH] = useState(0);
  function openExpanded() {
    setInputBoxH(inputBoxRef.current?.offsetHeight ?? 0);
    setInputExpanded(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }
  function closeExpanded() {
    setInputExpanded(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function renderFieldsNote() {
    if (!fieldsLeft.length) return null;
    return (
      <div className="px-3 text-[12.5px]" dir="rtl" style={{ color: isDark ? dk.textMuted : c.textLight, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif" }}>
          {fieldsWarn ? (
            <>
              נשארו שדות למילוי: {fieldsLeft.map((f) => `[${f}]`).join(", ")}
              <span className="mx-1.5">·</span>
              <button onClick={() => handleSend(true)} className="hover:underline" style={{ color: isDark ? dk.blue : c.primary }}>שליחה בכל זאת</button>
            </>
          ) : fieldsLeft.length === 1 ? "שדה אחד למילוי" : `${fieldsLeft.length} שדות למילוי · Tab למעבר`}
        </div>
    );
  }

  // ── Input box (shared between empty and normal state) ──────────────────
  function renderInput() {
    return (
      <div className="flex flex-col gap-2">
      {/* Example in use — set from the examples panel's ⋮ menu */}
      {inUseName && (
        <div className="flex justify-center" dir="rtl">
          <div
            className="flex items-center gap-2 rounded-md px-3 py-1.5 text-[13px]"
            style={{ backgroundColor: isDark ? "#243354" : c.badgeBg, color: isDark ? dk.text : c.darkBlue, fontFamily: "Noto Sans Hebrew, sans-serif" }}
          >
            <button onClick={onClearInUse} className="opacity-60 hover:opacity-100 transition-opacity" title="הפסקת השימוש בדוגמה">
              <X size={13} />
            </button>
            <span>דוגמה בשימוש: {inUseName}</span>
          </div>
        </div>
      )}
      {/* a shared prompt's notes for its users, above the input where they're read before typing
          (team meeting 2026-11-24); light blue, since grey read as disabled */}
      {notesShown && (
        <div className="rounded-[4px] px-3 py-2 text-[13px] leading-[1.5]" dir="rtl"
          style={{ backgroundColor: isDark ? "#243354" : "#f0f5ff", color: isDark ? dk.text : c.darkBlue, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif" }}>
          <span style={{ fontWeight: 600 }}>הנחיות שימוש:</span> {notesShown}
        </div>
      )}
      {inputExpanded && <div aria-hidden style={{ height: inputBoxH }} />}
      {inputExpanded && (
        <div
          className="fixed inset-0 z-[60]"
          style={{ backgroundColor: "rgba(15,23,42,0.32)" }}
          onMouseDown={closeExpanded}
        />
      )}
      <div
        ref={inputBoxRef}
        role={inputExpanded ? "dialog" : undefined}
        aria-modal={inputExpanded || undefined}
        aria-label={inputExpanded ? "שדה הכתיבה המורחב" : undefined}
        className={`relative rounded-lg border flex flex-col gap-2 ${inputExpanded ? "px-4 pt-4 pb-3" : "px-3 pt-3 pb-2"}`}
        style={{
          borderColor: isDark ? dk.border : c.inputBorder,
          boxShadow: inputExpanded ? "0px 8px 32px 0px rgba(0,0,0,0.16)" : "0px 2px 15px 0px rgba(0,0,0,0.05)",
          backgroundColor: isDark ? dk.input : "white",
          // lifted over the page: up to 960 wide, centred, 48 from the top and bottom of the screen
          ...(inputExpanded ? { position: "fixed", zIndex: 61, top: 48, bottom: 48, left: 24, right: 24, marginInline: "auto", maxWidth: 960 } : {}),
        }}
        dir="rtl"
      >
        {/* the uploaded document's row sits outside the field, so in the big window it's shown inside, above the text */}
        {inputExpanded && draft && (
          <div className="flex" dir="rtl" style={{ paddingLeft: "36px" }}>
            <DraftStrip name={draft.name} isDark={isDark} onRemove={draftRemovable ? () => setDraft(null) : undefined} downloadUrl={draft.url} />
          </div>
        )}
        {docLocked && !inputText ? (
          // Locked, the question line shows it: a grey well with a lock, the next step written in it
          <div
            className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[14px] select-none"
            style={{ backgroundColor: isDark ? dk.surface : c.hoverBg, color: isDark ? dk.textMuted : c.textGray, cursor: "not-allowed", fontFamily: "Noto Sans Hebrew, sans-serif" }}
            dir="rtl" aria-disabled
          >
            <Lock size={14} style={{ flexShrink: 0 }} />
            {docMode ? "השליחה תריץ את הפעולות שנבחרו על המסמך" : "יש לבחור בדיקה לביצוע על המסמך מהתפריט שלמטה"}
          </div>
        ) : detailedOpen ? (
          <DetailedInline
            key={detailedKey}
            ref={detailedRef}
            isDark={isDark}
            caseDocs={CASE_DOC_OPTIONS}
            // mid-conversation the input sits at the bottom, so it leaves the latest answer some room
            maxHeight={isEmpty ? (draft ? "calc(100vh - 322px)" : "calc(100vh - 272px)") : "calc(100vh - 360px)"}
            onSend={sendDetailed}
            onFieldsLeft={(fields) => setHeld({ detailed: true, fields })}
            onSaveToLibrary={(pr, share) => onSaveDetailed?.(pr, share)}
            onClose={() => { setQKind(baseKind); setPromptNotes(null); }}
          />
        ) : (
          <textarea
            ref={inputRef}
            rows={1}
            className={`w-full bg-transparent outline-none text-right text-[16px] resize-none docs-scroll ${inputExpanded ? "flex-1 min-h-0" : ""}`}
            style={{ color: isDark ? dk.text : c.text, fontFamily: "Noto Sans Hebrew, sans-serif", minHeight: "24px", maxHeight: inputExpanded ? "none" : `${growCap}px`, lineHeight: "1.5", paddingLeft: inputMulti || inputExpanded ? "32px" : undefined, ...RTL_RIGHT_SCROLL }}
            value={inputText}
            disabled={docLocked}
            onChange={(e) => { setInputText(e.target.value); if (!e.target.value) setPromptNotes(null); }}
            // Enter still sends — Shift+Enter is the way to a new line, as it is everywhere else
            onKeyDown={(e) => {
              if (e.key === "Escape" && inputExpanded) { e.preventDefault(); closeExpanded(); return; }
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
              // Tab moves from field to field while there are any left
              if (e.key === "Tab" && !e.shiftKey && fieldsLeft.length) { e.preventDefault(); selectField(e.currentTarget.selectionEnd); }
            }}
            dir="rtl"
            placeholder={docMode
              ? (draft ? "השליחה תריץ את הפעולות שנבחרו על המסמך" : "יש להעלות מסמך Word, ואז לשלוח כדי להריץ את הפעולות")
              : docLocked ? "יש לבחור בדיקה לביצוע על המסמך מהתפריט שלמטה"
              : draft ? "אפשר לשאול כאן כל שאלה על המסמך ועל התיק" : isEmpty ? "אפשר לשאול כאן כל שאלה בנוגע לתיק" : ""}
            autoFocus={isEmpty}
          />
        )}
        {/* Expand / collapse — in the field's top-left corner, once the text runs past a few lines;
            its name follows the state, as its tooltip and for screen readers */}
        {!detailedOpen && !(docLocked && !inputText) && (inputMulti || inputExpanded) && (
          <button
            onClick={inputExpanded ? closeExpanded : openExpanded}
            title={inputExpanded ? "הקטנת שדה הכתיבה" : "הגדלת שדה הכתיבה"}
            aria-label={inputExpanded ? "הקטנת שדה הכתיבה" : "הגדלת שדה הכתיבה"}
            className="absolute size-7 flex items-center justify-center rounded transition-colors"
            style={{ top: inputExpanded ? "12px" : "8px", left: inputExpanded ? "12px" : "8px", color: c.iconGray, backgroundColor: isDark ? dk.input : "white" }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = c.hoverBg; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = isDark ? dk.input : "white"; }}
          >
            {inputExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        )}
        {/* in the big window the [fields] note comes inside, above the actions, where it can be seen */}
        {inputExpanded && renderFieldsNote()}
        <div className="flex items-center gap-1.5" dir="ltr">
          {/* Send button — becomes a stop button while an agent run is in progress */}
          <button
            onClick={agentRunning ? handleStop : sendOff ? undefined : () => handleSend()}
            aria-disabled={sendOff}
            className="size-8 flex items-center justify-center rounded border flex-shrink-0 transition-colors"
            style={{
              borderColor: sendPressed ? c.primary : (isDark ? dk.border : c.border),
              backgroundColor: "transparent",
              color: c.iconGray,
              opacity: sendOff ? 0.4 : 1,
              cursor: sendOff ? "default" : "pointer",
            }}
            title={agentRunning ? "עצור" : wordsOver ? `יש לקצר את השאלה ב-${(inputWords - CHAT_WORD_LIMIT).toLocaleString("he-IL")} מילים` : "שלח"}
            onMouseEnter={e => { if (!sendPressed && !sendOff) e.currentTarget.style.backgroundColor = c.hoverBg; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; setSendPressed(false); }}
            onMouseDown={() => { if (!sendOff) setSendPressed(true); }}
            onMouseUp={() => setSendPressed(false)}
          >
            {agentRunning ? <Equal size={17} style={{ transform: "rotate(90deg)" }} /> : <ArrowUp size={17} />}
          </button>

          {/* The task menu — a basic or detailed question, or checks to run on a document */}
          <button
            ref={taskBtnRef}
            onClick={handleTaskToggle}
            aria-expanded={taskOpen}
            dir="rtl"
            className="flex items-center gap-1 h-7 px-2.5 rounded flex-shrink-0 text-[14px] transition-colors"
            style={{
              backgroundColor: "transparent",
              border: "none",
              // blue while it's the next step: locked with a document in, a check is what's left to pick
              color: docMode || detailedOpen || docLocked ? (isDark ? dk.blue : c.primary) : c.iconGray,
              fontFamily: "Noto Sans Hebrew, sans-serif",
            }}
            title="סוג הפנייה"
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = c.hoverBg; }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; }}
          >
            {/* the development version shows the picked mode's icon beside its name, as the July picker did */}
            {dev && !docMode && !docLocked && (() => { const k = kinds.find((k) => k.key === qKind)!; return <k.Icon size={14} style={{ flexShrink: 0, transform: k.mirror ? "scaleX(-1)" : undefined }} />; })()}
            <span>{docMode ? actions.filter((a) => picked[a.key]).map((a) => a.short).join(", ") : docLocked ? "בחירת בדיקה" : kinds.find((k) => k.key === qKind)!.label}</span>
            <ChevronDown
              size={11}
              style={{ transition: "transform 0.15s", transform: taskOpen ? "rotate(180deg)" : "none" }}
            />
          </button>

          {/* Scope selector — temporarily hidden: dev says it doesn't yet work together with agent mode. Kept here (and the lab page has a working copy) so it's easy to bring back once compatible. */}

          {/* Spacer — in the big window it carries the keys' hint */}
          <div className="flex-1 min-w-0 flex items-center gap-3">
            {/* word count — at the row's left, after the mode menu; from 1,000 words, or whenever
                there is text in the big window. Amber from 80%, red past the limit. */}
            {!detailedOpen && !docMode && inputWords > 0 && (inputExpanded || inputWords >= CHAT_WORD_SHOW) && (() => {
              const near = inputWords >= CHAT_WORD_LIMIT * 0.8;
              const col = wordsOver ? RED : near ? "#c97a00" : (isDark ? dk.textMuted : c.textLight);
              return (
                <span className="flex-none whitespace-nowrap text-[12px]" dir="rtl" style={{ paddingLeft: "4px", color: col, fontFamily: "Noto Sans Hebrew, sans-serif" }} aria-live="polite">
                  {wordsOver
                    ? <span style={{ fontWeight: 600 }}>חריגה של {(inputWords - CHAT_WORD_LIMIT).toLocaleString("he-IL")} מילים</span>
                    : <><span style={{ color: near ? col : (isDark ? dk.text : c.text), fontWeight: 700 }}>{inputWords.toLocaleString("he-IL")}</span> מתוך {CHAT_WORD_LIMIT.toLocaleString("he-IL")} מילים</>}
                </span>
              );
            })()}
            {inputExpanded && (
              <span className="flex-1 min-w-0 text-center truncate text-[12px]" dir="rtl" style={{ color: isDark ? dk.textMuted : c.textLight, fontFamily: "Noto Sans Hebrew, sans-serif" }}>
                Shift+Enter לשורה חדשה · Esc לסגירה
              </span>
            )}
          </div>

          {/* Case info — nudged right so its icon lines up with the input text above it, while the
              button keeps its full, comfortable hover padding (not trimmed on one side). */}
          <div className="flex items-center gap-1.5 min-w-0" style={{ marginInlineEnd: "-8px" }}>
            {/* Upload a draft. Word only — a check hands the file back marked up as Word. */}
            <input
              ref={fileRef}
              type="file"
              accept=".docx,.doc"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = ""; // so picking the same file twice still fires
                if (!f) return;
                setUploading(f.name);
                if (dev) setInputText(""); // the line locks with the document in, so nothing typed is left stranded in it
                // Demo only: reading a file takes no time here, so the loader is held a beat to be seen
                const [words] = await Promise.all([countDocxWords(f), new Promise((r) => setTimeout(r, 1500))]);
                setUploading(null);
                if (words !== null && words > WORD_LIMIT) {
                  setUploadError(`הקובץ כולל כ-${pagesOf(words)} עמודים. ניתן להעלות קבצים של עד ${WORD_LIMIT.toLocaleString("he-IL")} מילים (כ-${pagesOf(WORD_LIMIT)} עמודים).`);
                  return;
                }
                setUploadError(null);
                // straight into the conversation — the actions are in the menu beside the icon
                setDraft({ name: f.name, size: f.size, words, url: URL.createObjectURL(f) });
                if (!dev) requestAnimationFrame(() => inputRef.current?.focus());
              }}
            />
            {/* Upload a draft. One per conversation, so once it's in the icon goes grey and disabled.
                Blue while checks are ticked with no document yet: that is the next thing to click.
                Its tooltip is drawn here rather than by the browser: Windows lays native tooltips out
                left-to-right and wraps them on its own, which scrambled the Hebrew line with "Word" in it. */}
            {/* the reduced version has no document checks yet, and a document is only for them (Hanna, 2026-11-24) */}
            {!lite && <span className="relative flex-shrink-0">
              <button
                onClick={draft || uploading ? undefined : () => { setUploadTip(false); fileRef.current?.click(); }}
                aria-disabled={!!draft || !!uploading}
                aria-label="העלאת מסמך"
                className="size-7 flex items-center justify-center rounded flex-shrink-0 transition-colors"
                style={{
                  color: docMode && !draft ? (isDark ? dk.blue : c.primary) : c.iconGray,
                  opacity: draft ? 0.4 : 1,
                  cursor: draft || uploading ? "default" : "pointer",
                }}
                onMouseEnter={e => { if (!draft && !uploading) { e.currentTarget.style.backgroundColor = c.hoverBg; setUploadTip(true); } }}
                onMouseLeave={e => { e.currentTarget.style.backgroundColor = "transparent"; setUploadTip(false); }}
              >
                {uploading ? <Loader size={16} label="מעלה את המסמך" /> : <FilePlus size={15} />}
              </button>
              {uploadTip && !draft && !uploading && (
                <span
                  dir="rtl"
                  className="absolute z-50 rounded px-2.5 py-1.5 text-[12.5px] leading-snug whitespace-nowrap text-right pointer-events-none"
                  style={{
                    ...(isEmpty && !inputExpanded ? { top: "calc(100% + 6px)" } : { bottom: "calc(100% + 6px)" }),
                    right: 0, // its right edge on the icon's, like the text it reads with
                    backgroundColor: c.text, color: "white", fontFamily: "Noto Sans Hebrew, sans-serif",
                  }}
                >
                  <span className="block">העלאת מסמך</span>
                  <span className="block" style={{ opacity: 0.8 }}>קובץ Word עד {WORD_LIMIT.toLocaleString("he-IL")} מילים, כ-{pagesOf(WORD_LIMIT)} עמודים</span>
                </span>
              )}
            </span>}
            {/* Case info — aligned to the right, hoverable; opens the case picker. In the big window
                the click first shrinks it back, so the picker never opens over a window (Hanna, 2026-11-30) */}
            <button
              onClick={() => { if (inputExpanded) setInputExpanded(false); setCasePickOpen(true); }}
              title={inputExpanded ? "החלפת תיק (שדה הכתיבה יוקטן)" : "החלפת תיק"}
              className="flex items-center gap-1.5 min-w-0 overflow-hidden max-w-[380px] h-8 px-2 rounded transition-colors"
              dir="rtl"
              style={{ backgroundColor: "transparent" }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = c.hoverBg)}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = "transparent")}
            >
              <FolderOpen size={15} style={{ color: c.iconGray, flexShrink: 0 }} />
              <span className="truncate text-[14px]" style={{ color: isDark ? dk.text : c.text, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif" }}>
                ת&quot;א • 12345-67-89
                <span className="inline-block align-middle" style={{ width: "14px", height: "1px", margin: "0 2px", backgroundColor: isDark ? dk.text : c.text }} />
                יעקב אברמוב נ&apos; המרכז הרפואי קדם בע...
              </span>
              {/* the same list the history scopes by, so the two can never disagree about how
                  many cases this conversation is running on */}
              {CURRENT_CASES.length > 1 && (
                <span className="flex-shrink-0 text-[14px]" style={{ color: "#0068f5" }}>+{CURRENT_CASES.length - 1}</span>
              )}
            </button>
          </div>
        </div>
      </div>
      {/* the [fields] note sits under the input, outside it */}
      {!inputExpanded && renderFieldsNote()}
      <CasePicker open={casePickOpen} isDark={isDark} initial={CURRENT_CASES.map((k) => k.num)}
        onClose={() => { setCasePickOpen(false); requestAnimationFrame(() => inputRef.current?.focus()); }} />
      </div>
    );
  }

  // An answer to a question, every mode alike, cites its sources; the eye in the actions row hides them
  function renderCited(sentences: [string, number[]][]) {
    return (
      <p>
        {sentences.map(([text, nums], i) => (
          <span key={i}>
            {i > 0 && " "}{text}
            {showBadges && <>{" "}{nums.map((n) => <Badge key={n} num={n} />)}</>}
          </span>
        ))}
      </p>
    );
  }

  function renderFirstAnswer() {
    const showNum = showBadges;
    return (
      <>
        <p className="mb-3">
          התיק מוכן לישיבת הוכחות אחרונה במועד 19/5/24. התובע הגיש את כל ראיותיו, כולל תצהירים של עדים ומומחים רפואיים מטעמו.{" "}
          {showNum && (
            <>
              <Badge num={1} />
              <Badge num={2} />
              {citCollapsed ? (
                <button onClick={() => setCitCollapsed(false)} className="inline-flex items-center justify-center rounded-full size-5 mx-0.5 hover:opacity-80 flex-shrink-0" style={{ backgroundColor: c.badgeBg, color: c.iconGray, verticalAlign: "middle" }} title="הרחב">
                  <MoreHorizontal size={11} />
                </button>
              ) : (
                <>
                  <button onClick={() => setCitCollapsed(true)} className="inline-flex items-center justify-center rounded-full size-5 mx-0.5 hover:opacity-80 flex-shrink-0" style={{ backgroundColor: c.badgeBg, color: c.iconGray }} title="כווץ">
                    <Minimize2 size={11} style={{ transform: "rotate(45deg)" }} />
                  </button>
                  <Badge num={3} /><Badge num={4} /><Badge num={5} />
                </>
              )}
            </>
          )}
        </p>
        <p className="mb-3">
          הנתבע הגיש אף הוא את ראיותיו, לרבות חוות דעת מומחה וחוות דעת אקטואריות.{" "}
          {showNum && <Badge num={6} />}
        </p>
        <p>
          התובע הגיש בקשות להיתר להגשת תיעוד רפואי חדש שיצטבר עד למועד הדיון, וכן להארכת המועד להגשת סיכומים עקב שגיאות בחוות הדעת האקטואריות של הנתבע.{" "}
          {showNum && <><Badge num={7} /><Badge num={8} /></>}
        </p>
      </>
    );
  }

  // ── Scope dropdown (portal-like, fixed position) ──────────────────────
  function renderScopeDropdown() {
    if (!scopeOpen || !scopePos) return null;
    return (
      <>
        {/* Overlay */}
        <div className="fixed inset-0 z-[190]" onClick={() => setScopeOpen(false)} />
        {/* Dropdown */}
        <div
          style={{
            position: "fixed",
            ...(scopePos.top !== undefined ? { top: scopePos.top } : { bottom: scopePos.bottom }),
            right: scopePos.right,
            zIndex: 200,
            backgroundColor: "white",
            borderRadius: "12px",
            boxShadow: "0 8px 28px rgba(0,0,0,0.18)",
            width: "330px",
            overflow: "hidden",
          }}
          dir="rtl"
        >
          {/* Tooltip header */}
          <div className="px-4 pt-3.5 pb-3" style={{ borderBottom: `1px solid ${c.border}`, lineHeight: 1.3 }}>
            <span className="text-[14px]" style={{ color: c.textGray, fontFamily: "Noto Sans Hebrew, sans-serif" }}>
              {SCOPE_TOOLTIP}
            </span>
          </div>
          {/* Options */}
          {SCOPE_ORDER.map(opt => {
            const isCurrent = opt === scope;
            return (
              <button
                key={opt}
                onClick={() => { setScope(opt); setScopeOpen(false); }}
                className="w-full flex items-start justify-between px-4 py-3 text-right"
                style={{ backgroundColor: "transparent", cursor: "pointer" }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = c.hoverBg)}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = "transparent")}
              >
                <div className="flex flex-col gap-0.5">
                  <span
                    className="flex items-center gap-1.5 text-[14px]"
                    style={{
                      fontWeight: isCurrent ? 600 : 400,
                      color: isCurrent ? c.primary : c.text,
                      fontFamily: "Noto Sans Hebrew, sans-serif",
                    }}
                  >
                    {(() => { const I = SCOPE_CONFIG[opt].Icon; return <I size={15} style={{ color: isCurrent ? c.primary : c.iconGray, flexShrink: 0 }} />; })()}
                    {opt}
                  </span>
                  <span className="text-[14px] leading-snug" style={{ color: c.textGray, fontFamily: "Noto Sans Hebrew, sans-serif" }}>
                    {SCOPE_CONFIG[opt].desc}
                  </span>
                </div>
                {isCurrent && (
                  <div className="flex-shrink-0 mt-0.5">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path d="M2 7L5.5 10.5L12 3.5" stroke={c.primary} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </>
    );
  }

  // The same rows the tracker showed while the run was going, all finished — reopened from
  // the actions row so the record of what was done outlives the run itself.
  function renderStepLog(steps: RunStep[]) {
    return (
      // A short, light rule just as wide as the steps (plus a little) — a full-width line cut
      // the thread in two.
      <div className="flex flex-col gap-2 w-fit" dir="rtl" style={{ marginTop: "-6px", paddingTop: "14px", borderTop: `1px solid ${isDark ? dk.border : "#e8eaf1"}`, paddingInlineEnd: "24px", marginLeft: "auto" }}>
        {steps.map((step, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <Check size={13} strokeWidth={2.2} style={{ color: "#00854d", flexShrink: 0 }} />
            <span className="text-[13px]" style={{ color: isDark ? dk.textMuted : c.textLight, fontFamily: "Noto Sans Hebrew, sans-serif" }}>
              {step.text}
            </span>
          </div>
        ))}
      </div>
    );
  }

  // ── The draft's actions menu ──────────────────────────────────────────
  function renderUploadNotice() {
    return uploadError && <UploadLimitToast note={uploadError} onClose={() => setUploadError(null)} over={inputExpanded} />;
  }

  // ── The task menu (fixed position) ───────────────────────────────────
  function renderTaskMenu() {
    if (!taskOpen || !taskPos) return null;
    const close = () => { setTaskOpen(false); setChecksHelp(null); };
    const hover = isDark ? dk.input : c.hoverBg;
    const textCol2 = isDark ? dk.text : c.text;
    const subCol = isDark ? dk.textMuted : c.textGray;
    const pages = draft && draft.words !== null ? pagesOf(draft.words) : null;
    const panel = (pos: { top?: number; bottom?: number; right: number }, width: number): React.CSSProperties => ({
      position: "fixed", ...(pos.top !== undefined ? { top: pos.top } : { bottom: pos.bottom }), right: pos.right, zIndex: 200,
      backgroundColor: isDark ? dk.surface : "white", borderRadius: "12px", boxShadow: "0 8px 28px rgba(0,0,0,0.18)",
      width: `${width}px`, padding: "6px 0", fontFamily: "Noto Sans Hebrew, sans-serif",
    });
    const HELP_W = 320;
    // beside the menu on its right, or on its left when the menu is near the right edge
    const helpAt = (el: HTMLElement) => {
      const r = el.getBoundingClientRect(), menu = el.closest("[role=menu]")!.getBoundingClientRect();
      const top = Math.max(8, Math.min(r.top - 8, window.innerHeight - 280));
      return window.innerWidth - menu.right >= HELP_W + 8
        ? { top, right: window.innerWidth - menu.right - HELP_W - 6 }
        : { top, right: window.innerWidth - menu.left + 6 };
    };
    return (
      <>
        <div className="fixed inset-0 z-[190]" onClick={close} />
        <div dir="rtl" role="menu" style={{ ...panel(taskPos, dev ? DEV_MENU_W : TASK_MENU_W), maxHeight: taskPos.maxHeight, overflowY: "auto" }}>
          {kinds.map(({ key, label, desc, Icon, mirror }) => {
            const on = !docMode && !docLocked && key === qKind;
            return (
              <button
                key={key} role="menuitemradio" aria-checked={on} aria-disabled={docLocked}
                onClick={docLocked ? undefined : () => { setPicked(NO_KINDS); setQKind(key); close(); }}
                onMouseEnter={e => { if (!docLocked) e.currentTarget.style.backgroundColor = hover; }}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = "transparent")}
                className="w-full flex items-start justify-between gap-2 px-4 py-2.5 text-right"
                style={{ opacity: docLocked ? 0.5 : 1, cursor: docLocked ? "default" : "pointer" }}
              >
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="flex items-center gap-1.5 text-[14px]" style={{ color: on ? c.primary : textCol2, fontWeight: on ? 600 : 400 }}>
                    <Icon size={15} style={{ color: on ? c.primary : c.iconGray, flexShrink: 0, transform: mirror ? "scaleX(-1)" : undefined }} />
                    {label}
                  </span>
                  {desc && <span className="text-[13px] leading-snug" style={{ color: subCol }}>{desc}</span>}
                </span>
                {on && <Check size={15} style={{ color: c.primary, flexShrink: 0, marginTop: "3px" }} />}
              </button>
            );
          })}
          {!lite && <>
          <div className="mx-4 my-1.5" style={{ borderTop: `1px solid ${isDark ? dk.border : c.border}` }} />
          <div className="flex items-center gap-1 px-4 pt-1 pb-0.5 text-[12.5px]" style={{ color: subCol }}>
            פעולות על מסמך
            <button
              onClick={(e) => { const at = helpAt(e.currentTarget); setChecksHelp((v) => (v ? null : at)); }}
              className="size-5 flex items-center justify-center rounded-full hover:bg-black/5"
              style={{ color: checksHelp ? c.primary : c.iconGray }}
              title="מה הפעולות עושות" aria-expanded={!!checksHelp}
            >
              <HelpCircle size={14} />
            </button>
          </div>
          {/* the checks sit right in the menu; they tick rather than pick: any number run together */}
          {actions.map(({ key, title, Icon }) => {
            const done = usedChecks[key];
            const on = picked[key];
            const longWarn = key === "coherence" && on && pages !== null && pages > COHERENCE_PAGE_LIMIT;
            return (
              <div key={key} style={{ opacity: done ? 0.5 : 1 }}>
                <button
                  role="menuitemcheckbox" aria-checked={done || on} aria-disabled={done}
                  // ticking leaves the detailed question; the menu stays open for more ticks
                  onClick={done ? undefined : () => { setQKind(baseKind); setPicked((k) => ({ ...k, [key]: !k[key] })); }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 text-right"
                  style={{ cursor: done ? "default" : "pointer" }}
                  onMouseEnter={e => { if (!done) e.currentTarget.style.backgroundColor = hover; }}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = "transparent")}
                >
                  <span className="flex"><Tick checked={done || on} muted={done} /></span>
                  <span className="flex flex-col gap-0.5 min-w-0">
                    <span className="flex items-center gap-1.5 text-[14px]" style={{ color: textCol2 }}>
                      <Icon size={15} style={{ color: c.iconGray, flexShrink: 0 }} />
                      {title}
                      {done && <span className="text-[12.5px]" style={{ color: subCol }}>· בוצעה בשיחה זו</span>}
                    </span>
                  </span>
                </button>
                {longWarn && (
                  <div className="mx-4 mb-2 flex items-start gap-1.5 text-[12.5px] leading-snug rounded px-2 py-1.5" style={{ color: "#7a4a00", backgroundColor: "#fff3d6" }}>
                    <Info size={14} style={{ color: "#d18a00", flexShrink: 0, marginTop: "2px" }} />
                    <span>המסמך ארוך (כ-{pages} עמודים). מעל {COHERENCE_PAGE_LIMIT} עמודים הבדיקה פחות מדויקת.</span>
                  </div>
                )}
              </div>
            );
          })}
          </>}
        </div>

        {checksHelp && (
          <div dir="rtl" role="dialog" aria-label="פעולות על מסמך" style={{ ...panel(checksHelp, HELP_W), padding: "12px 16px" }}>
            <div className="text-[13px] mb-2" style={{ color: textCol2, fontWeight: 600 }}>פעולות על מסמך</div>
            <div className="text-[12.5px] leading-snug mb-2.5" style={{ color: subCol }}>מעלים מסמך Word ובוחרים פעולה אחת או כמה.</div>
            <div className="flex flex-col gap-2.5">
              {actions.map(({ key, title, desc, Icon }) => (
                <div key={key} className="flex items-start gap-1.5">
                  <Icon size={15} style={{ color: c.iconGray, flexShrink: 0, marginTop: "2px" }} />
                  <span className="flex flex-col gap-0.5 text-[13px] leading-snug">
                    <span style={{ color: textCol2 }}>{title}</span>
                    <span className="text-[12.5px]" style={{ color: subCol }}>{desc}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </>
    );
  }

  // ── Empty state ────────────────────────────────────────────────────────
  if (isEmpty) {
    return (
      <>
        {/* a detailed question grows from the middle: the greeting gives way, and past the screen's height the parts scroll */}
        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-6 min-w-0" style={{ backgroundColor: bg }}>
          <div className="w-full max-w-[768px] flex flex-col gap-4">
            {/* Once the question runs long (4+ lines, where the expand button shows), the greeting
                fades and folds away so the field has the room; it comes back when the text shortens. */}
            {!detailedOpen && (() => {
              const hideGreeting = inputLong || inputExpanded;
              return (
                <div
                  aria-hidden={hideGreeting}
                  style={{
                    display: "grid",
                    gridTemplateRows: hideGreeting ? "0fr" : "1fr",
                    opacity: hideGreeting ? 0 : 1,
                    marginBottom: hideGreeting ? "-16px" : "0px",     // fold the column's gap too
                    transition: "grid-template-rows 240ms ease, opacity 160ms ease, margin-bottom 240ms ease",
                  }}
                >
                  <div style={{ overflow: "hidden", minHeight: 0 }}>
                    <p
                      className="text-right text-[22px] font-medium mb-2"
                      style={{ color: isDark ? dk.textMuted : c.textLight, fontFamily: "Noto Sans Hebrew, sans-serif", direction: "rtl" }}
                    >
                      שלום, כבוד השופט/ת. במה אוכל לעזור?
                    </p>
                  </div>
                </div>
              );
            })()}
            {draft && <div className="flex" dir="rtl"><DraftStrip name={draft.name} isDark={isDark} onRemove={draftRemovable ? () => setDraft(null) : undefined} downloadUrl={draft.url} /></div>}
            {renderInput()}
          </div>
        </div>
        {renderScopeDropdown()}
        {renderTaskMenu()}
        {renderUploadNotice()}
      </>
    );
  }

  // ── Normal state ───────────────────────────────────────────────────────
  return (
    <>
      <div className="flex-1 flex flex-col overflow-hidden min-w-0" style={{ backgroundColor: bg }}>
        <div ref={scrollRef} className="flex-1 overflow-y-auto docs-scroll">
          {/* The draft's file card, pinned. The band that holds it takes the page's own background,
              so the thread disappears under it as it scrolls instead of showing around the card —
              and, being the page colour, it draws no line across the conversation. */}
          {draft && (
            <div className="sticky top-0 z-10 px-6 pt-3 pb-2 flex justify-center" style={{ backgroundColor: bg }}>
              <div className="w-full max-w-[768px] flex" dir="rtl">
                <DraftStrip name={draft.name} isDark={isDark} onRemove={draftRemovable ? () => setDraft(null) : undefined} downloadUrl={draft.url} />
              </div>
            </div>
          )}
          <div className="px-6 py-4 flex flex-col items-center gap-4">
            {messages.map((msg, i) => {
              const isLast = i === messages.length - 1;
              const showingAgentProgress = (!!msg.agent || !!msg.proof) && isLast && agentRunning;
              return (
                <div key={i} data-chat-turn className="w-full max-w-[768px] flex flex-col gap-3">
                  {/* Saving and sharing sit on the question, not on the answer — the question is
                      the reusable part. They live INSIDE the bubble, absolutely placed at its free
                      left corner, so they cost the thread no height at all: a reserved strip under
                      every question pushed the answer down whether or not anyone was hovering. */}
                  <div className="group relative rounded px-4 py-3" style={{ backgroundColor: isDark ? "rgba(0,115,234,0.12)" : "rgba(204,229,255,0.5)" }} dir="rtl">
                    <p data-chat-q className="text-[15px] text-right whitespace-pre-line" style={{ color: textCol, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif" }}>{msg.q}</p>
                    <div
                      className="absolute opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
                      style={{ left: "6px", bottom: "4px" }}
                    >
                      <QuestionActions
                        isDark={isDark}
                        onSave={() => onSaveQuestion?.(msg.q)}
                      />
                    </div>
                  </div>
                  <div>
                    <div data-chat-a className="text-right text-[15px] leading-relaxed" style={{ color: textCol, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif", direction: "rtl" }}>
                      {showingAgentProgress ? renderAgentProgress()
                        : msg.proof ? <ProofAnswer isDark={isDark} run={msg.proof} />
                        : msg.withDraft ? renderCited(DRAFT_ANSWER)
                        : msg.agent ? renderCited(AGENT_ANSWER)
                        : renderFirstAnswer()}
                    </div>
                    {!showingAgentProgress && (
                      <MessageActions
                        isDark={isDark}
                        showBadges={showBadges}
                        onToggleBadges={() => setShowBadges((v) => !v)}
                        proof={msg.proof}
                        hasLog={!!msg.logSteps}
                        logOpen={openLog === i}
                        onToggleLog={() => setOpenLog((n) => (n === i ? null : i))}
                        onSaveQuestion={onSaveQuestion ? () => onSaveQuestion(msg.q) : undefined}
                        onShareQuestion={onShareQuestion ? () => onShareQuestion(msg.q) : undefined}
                        rate={(() => {
                          const info = msg.promptId ? rateInfo?.(msg.promptId) : null;
                          return info && msg.promptId ? { name: info.name, myRating: info.myRating, onRate: (n: number) => onRatePrompt?.(msg.promptId!, n) } : undefined;
                        })()}
                      />
                    )}
                    {/* The run's own log, reopened after the fact from the actions row above */}
                    {!showingAgentProgress && openLog === i && msg.logSteps && renderStepLog(msg.logSteps)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 pb-4 pt-2 flex flex-col items-center">
          <div className="w-full max-w-[768px]">
            {renderInput()}
          </div>
        </div>
      </div>
      {renderScopeDropdown()}
      {renderTaskMenu()}
      {renderUploadNotice()}
    </>
  );
}

// ── Header ─────────────────────────────────────────────────────────────────
// Mock: set isAdmin = true to simulate an admin user (dev team: wire to real auth)
const IS_ADMIN = true;

function AppHeader({ isDark, onToggleDark }: { isDark: boolean; onToggleDark: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="absolute top-0 left-0 right-0 h-12 flex items-center justify-between px-8 z-30" style={{ backgroundColor: isDark ? dk.header : c.headerBg }}>
      <div className="flex items-center gap-3">

        {/* User avatar + name — clickable for admin */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(v => !v)}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1 transition-colors"
            style={{ backgroundColor: menuOpen ? (isDark ? "#2a3150" : c.hoverBg) : "transparent" }}
          >
            <div className="size-7 rounded-full flex items-center justify-center text-white text-[13px] flex-shrink-0 select-none" style={{ backgroundColor: "#6b7ea8", fontFamily: "Noto Sans Hebrew, sans-serif" }}>כש</div>
            <div className="flex flex-col leading-tight text-right">
              <span className="text-[13px] whitespace-nowrap" style={{ color: isDark ? dk.blue : c.darkBlue, fontFamily: "Noto Sans Hebrew, sans-serif" }}>כבוד השופט/ת</span>
            </div>
          </button>

          {/* Dropdown menu */}
          {menuOpen && (
            <div
              className="absolute top-full mt-1 left-0 rounded-lg py-1 z-50"
              style={{
                minWidth: "180px",
                backgroundColor: isDark ? dk.surface : "white",
                border: `1px solid ${isDark ? dk.border : c.border}`,
                boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
              }}
            >
              {/* Personal settings — primary need for most users, shown first */}
              <button
                disabled
                className="w-full flex items-center gap-2.5 px-3 py-2 text-[14px] text-right"
                style={{ color: isDark ? dk.textMuted : c.textLight, cursor: "not-allowed", direction: "rtl" }}
              >
                הגדרות אישיות
                <span className="text-[10px] mr-auto px-1.5 py-0.5 rounded" style={{ backgroundColor: c.hoverBg, color: c.textLight }}>בקרוב</span>
              </button>
              {IS_ADMIN && (
                <>
                  <div style={{ borderTop: `1px solid ${isDark ? dk.border : c.border}`, margin: "4px 0" }} />
                  <a
                    href="/studioOS/mishpat/admin"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-[14px] transition-colors"
                    style={{ color: isDark ? dk.text : c.text, direction: "rtl" }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = isDark ? dk.border : c.hoverBg)}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "transparent")}
                  >
                    <Shield size={14} style={{ color: c.primary }} />
                    ניהול מערכת
                  </a>
                </>
              )}
            </div>
          )}
        </div>

        {/* Dark mode toggle */}
        {/* The knob slides — right in light mode, left in dark (the RTL reading of off → on) — and
            shows the mode a click will switch to: a moon in light mode, a sun in dark. */}
        <button
          onClick={onToggleDark}
          role="switch"
          aria-checked={isDark}
          className="relative rounded-full cursor-pointer flex-shrink-0 transition-colors duration-200"
          style={{ width: 40, height: 22, backgroundColor: isDark ? "#334155" : c.border }}
          title={isDark ? "מצב בהיר" : "מצב כהה"}
        >
          <span
            className="absolute top-[2px] left-[2px] size-[18px] rounded-full flex items-center justify-center transition-transform duration-200 ease-out"
            style={{
              backgroundColor: isDark ? "#0f172a" : "white",
              boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
              transform: isDark ? "translateX(0)" : "translateX(18px)",
            }}
          >
            {isDark ? <Sun size={11} style={{ color: "#FCD34D" }} /> : <Moon size={11} style={{ color: "#4A5568" }} />}
          </span>
        </button>
      </div>

      <div className="flex items-center gap-2" dir="rtl">
        <Logo />
        <span className="font-medium text-[16px] whitespace-nowrap" style={{ color: isDark ? dk.blue : c.darkBlue, fontFamily: "Noto Sans Hebrew, sans-serif", lineHeight: "1" }}>נט המשפט</span>
      </div>
    </header>
  );
}

// ── History (שיחות אחרונות) ────────────────────────────────────────────────
// Ported from the product's Figma (node 15215:8559), with the ⋯ menu from 17660:11727.
// Every conversation carries the case it ran on as a tag above its title; a conversation
// that spans several cases hides them behind a "N תיקים" chip that opens in place.
type HistCase = { name: string; num: string; kind: string };
type HistConv = { id: string; title: string; cases: HistCase[]; proof?: boolean; detailed?: boolean };
type HistGroup = { label: string; items: HistConv[] };

// The width the panel actually ships at in production. The title had to shorten to fit the scope
// control beside it on one line — see the header comment below.
const HISTORY_WIDTH = 260;

const hc = (name: string, num: string, kind = 'ת"א'): HistCase => ({ name, num, kind });

// The cases the chat is open on. A conversation can run on more than one, which is what the
// composer's "+N" means — so the composer, the history's scope control and its filter all read
// from this one list and can't drift apart.
const CURRENT_CASES: HistCase[] = [
  hc('יעקב אברמוב נ׳ המרכז הרפואי קדם בע"מ', "12345-67-89"),
  hc('עזבון אברמוב נ׳ מגדל חברה לביטוח בע"מ', "45210-03-24"),
];
const CURRENT_CASE = CURRENT_CASES[0];
const CURRENT_NUMS = new Set(CURRENT_CASES.map((cs) => cs.num));
const inScope = (cs: HistCase) => CURRENT_NUMS.has(cs.num);

const CASE_POOL: HistCase[] = [
  hc('משה כהן ובניו בע"מ נ׳ משה לוי ובניו בע"מ', "59198-67-89"),
  hc('שרה יוסף בע"מ נ׳ דוד פרץ בע"מ', "59198-67-90"),
  hc("אורי אברהם נגד מיה גולד", "59198-67-91"),
  hc("יוסי רוזן נגד רונית דליה ואחרים", "59198-67-92"),
  hc("בת שבע אלמוג נ׳ עידו שחר", "59198-67-93"),
  hc('דניאל שמש בע"מ נ׳ אורלי בר', "59198-67-94"),
];
// A conversation may run on at most five cases — the product's own ceiling, so no seed row
// should ever exceed it. `withCurrent` puts an open case in the list, so the filter and the
// bolding both have a multi-case row to land on.
const MAX_CASES_PER_CONV = 5;
const manyCases = (n: number, withCurrent = false): HistCase[] => {
  const total = Math.min(n, MAX_CASES_PER_CONV);
  const rest = Array.from({ length: withCurrent ? total - 1 : total }, (_, i) =>
    hc(CASE_POOL[i % CASE_POOL.length].name, `${59198 + i}-67-${89 + i}`));
  return withCurrent ? [CURRENT_CASE, ...rest] : rest;
};

const HISTORY_GROUPS: HistGroup[] = [
  {
    label: "היום",
    items: [
      { id: "h1", title: "הכן רשימת כל האזכורים בסיכומי התובע - חקיקה ופסיקה", cases: [CURRENT_CASE] },
      // two of its five are cases the chat is open on — this is the row the bold is for
      { id: "h2", title: "השווה בין גרסאות התצהיר של העדים", cases: [...CURRENT_CASES, ...manyCases(3)] },
      { id: "h3", title: "סכם את החלטת הביניים מיום 12.6", cases: [CASE_POOL[0]] },
      // a conversation that holds a detailed question is marked with the same wand as the prompt table
      { id: "h4", title: "טיוטת גזר דין מפורט", cases: [CURRENT_CASE], detailed: true },
    ],
  },
  {
    label: "אתמול",
    items: [
      { id: "y1", title: "הכן רשימת כל האזכורים בסיכומי התובע - חקיקה ופסיקה", cases: [CASE_POOL[0]] },
      { id: "y2", title: "אתר סתירות בין כתב התביעה לתצהיר", cases: manyCases(5) },
      { id: "y3", title: "טיוטת החלטה בבקשה לסעד זמני", cases: [CURRENT_CASE] },
      { id: "y4", title: "רשימת מועדים דיוניים פתוחים", cases: [CURRENT_CASES[1]] },
    ],
  },
  {
    label: "ישן יותר",
    items: [
      // five cases, one of them the open one — the needle the bold has to find
      { id: "o1", title: "הכן רשימת כל האזכורים בסיכומי התובע", cases: manyCases(5, true) },
      { id: "o2", title: "בדוק טענת התיישנות בכתב התביעה", cases: [CURRENT_CASE], detailed: true },
      { id: "o3", title: "סכם את חוות דעת המומחה מטעם בית המשפט", cases: [CASE_POOL[4]] },
    ],
  },
];

// If the open cases have no history at all, opening the panel onto תיקי השיחה would land on an
// empty list. The scope starts on כל התיקים instead — the control moves with it, so the list and
// the button still agree; the panel just doesn't open onto nothing.
const HAS_SCOPED_HISTORY = HISTORY_GROUPS.some((g) => g.items.some((it) => it.cases.some(inScope)));

// The tag reads right-to-left: סוג • מספר — שם התיק. The name sits on the left and is the
// part that gives way, so the identifying half (סוג + מספר) is never the thing that truncates.
// `strong` marks a case the open conversation is actually running on, so that in a row holding
// several cases you can see at a glance which of them is the one you're in.
function CaseTag({ cs, bg, fg, strong }: { cs: HistCase; bg: string; fg: string; strong?: boolean }) {
  return (
    <div className="w-full h-5 flex items-center rounded-[4px] pr-2 pl-1 overflow-hidden" style={{ backgroundColor: bg }}>
      <div className="flex-1 min-w-0 flex items-center text-[12px] leading-[18px] whitespace-nowrap" style={{ color: fg, fontWeight: strong ? 600 : undefined }}>
        <span className="flex-shrink-0">{cs.kind}</span>
        <span className="flex-shrink-0 px-[2px] font-light">•</span>
        <span className="flex-shrink-0">{cs.num}</span>
        <span className="flex-shrink-0">{" — "}</span>
        <span className="flex-1 min-w-0 overflow-hidden text-ellipsis">{cs.name}</span>
      </div>
    </div>
  );
}

function HistoryPanel({ isDark, caseOnly, onCaseOnly, data, setData }: {
  isDark: boolean;
  // The list lives on the page: a finished proofread has to be able to add to it.
  data: HistGroup[];
  setData: React.Dispatch<React.SetStateAction<HistGroup[]>>;
  onClose?: () => void;
  // Users asked for this: opening the history while a case is open shows that case only. The state
  // lives on the page, not here, so turning the filter off survives closing and reopening the panel.
  caseOnly: boolean;
  onCaseOnly: (v: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const [pendingDelete, setPendingDelete] = useState<HistConv | null>(null);
  // Which multi-case conversations have their case list open. Collapsed by default.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [scopeOpen, setScopeOpen] = useState(false);
  const scopeRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleCases = (id: string) =>
    setExpanded((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  // Close the ⋯ menu on an outside press. Containment is tested rather than relying on
  // stopPropagation: mousedown fires before click, so closing blindly here would unmount
  // the menu and its own items would never receive the click.
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(null); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  // Same containment test as the ⋯ menu — the trigger sits outside scopeRef, so a blind close on
  // mousedown would swallow the click that is meant to toggle it shut.
  useEffect(() => {
    if (!scopeOpen) return;
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!scopeRef.current?.contains(t) && !scopeRef.current?.parentElement?.contains(t)) setScopeOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [scopeOpen]);

  // A press outside the row puts the title back. It clears the query too: a closed search that
  // still filtered the list would leave a shortened list with nothing on screen explaining it.
  useEffect(() => {
    if (!searchOpen) return;
    const close = (e: MouseEvent) => {
      if (!searchRef.current?.contains(e.target as Node)) { setQ(""); setSearchOpen(false); }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [searchOpen]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 1800);
    return () => clearTimeout(t);
  }, [note]);

  const editItems = (id: string, fn: (it: HistConv) => HistConv[]) =>
    setData((d) => d.map((g) => ({ ...g, items: g.items.flatMap((it) => (it.id === id ? fn(it) : [it])) })));
  const removeConv = (id: string) => editItems(id, () => []);
  const duplicateConv = (it: HistConv) => editItems(it.id, (x) => [x, { ...x, id: `${x.id}-${uid()}` }]);
  const renameConv = (id: string, title: string) => editItems(id, (x) => [{ ...x, title: title.trim() || x.title }]);

  const bg = isDark ? dk.surface : "white";
  const titleCol = isDark ? dk.text : c.text;
  const subCol = isDark ? dk.textMuted : c.iconGray;
  const line = isDark ? dk.border : "#e6e9ef";
  const tagBg = isDark ? "#233150" : "#ebf3ff";
  const chipBg = isDark ? "#22304f" : "#e4eefb";
  // The case row is outlined rather than tinted, so the panel's colour now comes only from the
  // tags and chips in the list itself.
  const scopeBg = "transparent";
  const scopeBgHover = isDark ? dk.border : c.hoverBg;
  const rowHover = isDark ? "#222a40" : "#f7fafd";
  const font = "Noto Sans Hebrew, sans-serif";

  const term = q.trim();
  // a conversation belongs to the current scope if it touched ANY of the open cases
  const matchesCase = (it: HistConv) => it.cases.some(inScope);
  const groups = data
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          (!caseOnly || matchesCase(it)) &&
          (!term || it.title.includes(term) || it.cases.some((cs) => cs.name.includes(term) || cs.num.includes(term))),
      ),
    }))
    .filter((g) => g.items.length > 0);

  const scopeItem = (v: boolean, label: string, sub: string) => (
    <button
      onClick={() => { setScopeOpen(false); onCaseOnly(v); }}
      className="w-full flex items-start gap-2 px-3 py-2 text-right transition-colors"
      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = isDark ? dk.border : "#ebf3ff")}
      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
    >
      <Check size={16} style={{ color: c.primary, flexShrink: 0, marginTop: "2px", visibility: caseOnly === v ? "visible" : "hidden" }} />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] leading-[18px]" style={{ color: titleCol }}>{label}</span>
        <span className="block truncate text-[12px] leading-[16px]" style={{ color: subCol }}>{sub}</span>
      </span>
    </button>
  );

  // The Figma keeps מחיקה in the same colour as the rest — no red — so this does too.
  const menuItem = (label: string, Icon: LucideIcon, onClick: () => void) => (
    <button
      onClick={() => { setMenu(null); onClick(); }}
      className="w-full flex items-center justify-start gap-2 px-[18px] py-2.5 text-[14px] transition-colors"
      style={{ color: titleCol }}
      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = isDark ? dk.border : "#ebf3ff")}
      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
    >
      <Icon size={18} style={{ color: subCol, flexShrink: 0 }} />
      {label}
    </button>
  );

  return (
    <div className="h-full flex flex-col relative" style={{ backgroundColor: bg, borderLeft: `1px solid ${isDark ? dk.border : c.inputBorder}`, fontFamily: font }} dir="rtl">
      {/* Header — collapse, title and the scope control on one line, the search field under it.
          The scope is two words rather than the case's name: what the reader needs from it is
          which of the two lists they are looking at, and the case is named all over the screen
          already. */}
      <div className="px-[18px] pt-4 pb-2">
        <div className="flex items-center gap-2 h-8">
          {/* both sized so the two never meet: the panel is 300px wide and the title and the
              control have to share one line without either giving way */}
          {/* "היסטוריה" rather than "שיחות אחרונות": at 260 the two didn't share a line, and of the
              short options this is the one that doesn't collide with the control beside it — "שיחות"
              next to "תיקי השיחה" uses the same word for the list and for the open conversation. */}
          <span className="text-[16px] leading-[1.25] flex-shrink-0" style={{ color: subCol }}>היסטוריה</span>
          <div className="flex-1" />
          {/* pulled out to the search field's edge, so the header has one left margin and not two */}
          <div
            className="flex items-center rounded-[4px] flex-shrink-0 overflow-hidden"
            style={{ border: `1px solid ${isDark ? dk.border : c.primaryLight}`, marginInlineEnd: "-8px" }}
          >
            {/* Not "תיק זה" / "תיקים אלו": a pointer needs something nearby to point at, and the
                cases are named at the far end of the screen, in the composer. "תיקי השיחה" names
                itself, and singular/plural is then a one-letter difference rather than a decision. */}
            {([[true, CURRENT_CASES.length > 1 ? "תיקי השיחה" : "תיק השיחה"], [false, "כל התיקים"]] as const).map(([v, label]) => (
              <button
                key={label}
                onClick={() => onCaseOnly(v)}
                className="h-[22px] px-2 text-[12.5px] whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: caseOnly === v ? (isDark ? "#243354" : "#eaf2ff") : "transparent",
                  color: caseOnly === v ? c.primary : subCol,
                }}
                title={v ? CURRENT_CASES.map((cs) => `${cs.kind} • ${cs.num} — ${cs.name}`).join("\n") : "כל השיחות, מכל התיקים"}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {/* the field reaches as wide as the rows below it do — their hover band bleeds 8px past
            the header padding, and a search that stopped short of it read as inset */}
        <div className="relative mt-2 -mx-2">
          <Search size={15} style={{ position: "absolute", top: 8, right: 8, color: subCol }} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setQ(""); }}
            placeholder="חיפוש שיחה"
            className="w-full h-8 rounded-[4px] pr-7 pl-2.5 outline-none text-[13.5px] text-right"
            style={{ color: titleCol, fontFamily: font, backgroundColor: isDark ? dk.input : "white", border: `1px solid ${isDark ? dk.border : c.inputBorder}` }}
          />
        </div>
      </div>

      {/* outer ltr → scrollbar on the right (like the chat); inner rtl keeps the content */}
      <div className="flex-1 overflow-y-auto docs-scroll" dir="ltr">
        <div className="px-[18px] pb-4" dir="rtl">
          {groups.length === 0 && (
            <div className="pt-6 flex flex-col items-center gap-2 text-center">
              <p className="text-[14px]" style={{ color: subCol }}>
                {/* the panel never OPENS here — this is only reachable by choosing תיקי השיחה
                    when there is nothing in it, and then saying so beats silently widening */}
                {caseOnly && !term ? "אין שיחות קודמות" : "לא נמצאו שיחות"}
              </p>
              {caseOnly && (
                <button onClick={() => onCaseOnly(false)} className="text-[13px] underline" style={{ color: c.primary }}>
                  הצג את כל התיקים
                </button>
              )}
            </div>
          )}
          {groups.map((g, gi) => (
            <div key={g.label}>
              {/* the day label belongs to the rows under it, so it sits close to them and far from the group above */}
              {/* the label belongs to the rows under it, so it sits right on top of them and far
                  from the group above */}
              {/* the lightest grey on the panel: the day is context for the rows, not a heading
                  that competes with them */}
              <div className={`${gi === 0 ? "pt-0.5" : "pt-5"} -mb-1 text-[12px] leading-[1.2]`} style={{ color: isDark ? dk.textMuted : c.textLight }}>{g.label}</div>
              {g.items.map((it) => {
                const multi = it.cases.length > 1;
                const isOpen = expanded.has(it.id);
                // How many of this row's cases the open conversation is also running on — the same
                // thing the bold says once the chip is open, said while it is still shut. It only
                // belongs to the scoped view: under כל התיקים you are browsing everything, and the
                // list should read as a plain list rather than keep pointing back at the open case.
                const mine = caseOnly ? it.cases.filter(inScope).length : 0;
                return (
                  <div
                    key={it.id}
                    className="pt-1.5 pb-2.5 px-2 -mx-2 transition-colors"
                    style={{ borderBottom: `1px solid ${line}` }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = rowHover)}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                  >
                    {multi ? (
                      <div className="flex flex-col gap-1 items-start">
                        <button
                          onClick={() => toggleCases(it.id)}
                          className="flex items-center gap-0.5 rounded-[3px] px-[3px] py-[2px] cursor-pointer"
                          style={{ backgroundColor: chipBg, color: titleCol }}
                        >
                          <span className="text-[12.5px] leading-4">{it.cases.length} תיקים</span>
                          {mine > 0 && (
                            <span className="text-[12.5px] leading-4">
                              <span className="font-light px-[3px]">·</span>
                              {/* not "משיחה זו": the chip sits inside a row that is itself a
                                  conversation, so "זו" would point at the row rather than at the
                                  one you're in */}
                              <span style={{ fontWeight: 600 }}>{mine} בשיחה הנוכחית</span>
                            </span>
                          )}
                          <ChevronDown size={12} style={{ transform: isOpen ? "rotate(180deg)" : undefined, transition: "transform .15s" }} />
                        </button>
                        {isOpen && it.cases.map((cs, i) => <CaseTag key={i} cs={cs} bg={tagBg} fg={titleCol} strong={caseOnly && inScope(cs)} />)}
                      </div>
                    ) : caseOnly ? null : (
                      // scoped to one case, every row would carry the same tag — the header already
                      // says it, so the list itself is what changes shape between the two scopes
                      <CaseTag cs={it.cases[0]} bg={tagBg} fg={titleCol} />
                    )}

                    <div className="flex items-center gap-2 mt-1">
                      {renaming?.id === it.id ? (
                        <input
                          autoFocus
                          value={renaming.draft}
                          onChange={(e) => setRenaming({ id: it.id, draft: e.target.value })}
                          onBlur={() => { renameConv(it.id, renaming.draft); setRenaming(null); }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") { renameConv(it.id, renaming.draft); setRenaming(null); }
                            if (e.key === "Escape") setRenaming(null);
                          }}
                          className="flex-1 min-w-0 text-right text-[14px] leading-4 rounded px-1 py-0.5 outline-none"
                          style={{ color: titleCol, backgroundColor: isDark ? dk.input : "white", border: `1px solid ${c.primary}`, fontFamily: font }}
                        />
                      ) : (
                        <button className="flex-1 min-w-0 text-right text-[14px] leading-4" style={{ color: titleCol }}>
                          <span
                            className="block overflow-hidden"
                            style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" } as React.CSSProperties}
                          >
                            {it.proof && <span className="inline-block align-middle ml-1"><ProofHistoryIcon color={c.primary} /></span>}
                            {it.detailed && (
                              <span className="inline-block align-middle ml-1" title="כוללת שאלה מפורטת">
                                <WandSparkles size={13} style={{ color: subCol, transform: "scaleX(-1)" }} />
                              </span>
                            )}
                            {it.title}
                          </span>
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          setMenu((m) => (m?.id === it.id ? null : { id: it.id, top: Math.min(r.bottom + 4, window.innerHeight - 150), left: r.left }));
                        }}
                        className="size-6 flex items-center justify-center rounded flex-shrink-0 hover:bg-black/5 transition-colors"
                        style={{ color: titleCol, backgroundColor: menu?.id === it.id ? (isDark ? dk.border : c.hoverBg) : undefined }}
                        title="אפשרויות"
                      >
                        <MoreHorizontal size={16} />
                      </button>
                    </div>

                    {menu?.id === it.id && (
                      <div
                        ref={menuRef}
                        className="fixed z-[70] py-1 overflow-hidden"
                        style={{
                          top: menu.top, left: menu.left, width: "176px",
                          backgroundColor: isDark ? dk.surface : "white",
                          border: `1px solid ${isDark ? dk.border : c.inputBorder}`,
                          borderRadius: "4px",
                          boxShadow: "0px 6px 20px rgba(0,0,0,0.2)",
                        }}
                        dir="rtl"
                      >
                        {menuItem("העתקת שיחה", Copy, () => {
                          navigator.clipboard?.writeText(it.title);
                          setNote("השיחה הועתקה");
                        })}
                        {menuItem("שינוי שם", Pencil, () => setRenaming({ id: it.id, draft: it.title }))}
                        {menuItem("מחיקה", Trash2, () => setPendingDelete(it))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {note && (
        <div
          className="absolute left-1/2 bottom-4 z-[75] px-3 py-1.5 rounded-md text-[13px] whitespace-nowrap"
          style={{ transform: "translateX(-50%)", backgroundColor: "#2b3247", color: "white" }}
        >
          {note}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDelete
          isDark={isDark}
          kind="שיחה"
          name={pendingDelete.title}
          onConfirm={() => { removeConv(pendingDelete.id); setPendingDelete(null); }}
          onClose={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}

// ── Examples (דוגמאות) ─────────────────────────────────────────────────────
// A דוגמה is the named item in the panel; it holds up to MAX_TEXTS pasted טקסטים,
// and all of its texts together may not exceed MAX_WORDS. The quota is per‑example:
// one example filling up takes nothing away from another.
const MAX_TEXTS = 5;
const MAX_WORDS = 50000;
// Vibe's own status colours: --negative-color and --color-working_orange (RED lives in ./theme)
const AMBER = "#fdab3d";
const NEAR_FULL = 0.8; // the bar turns amber from here up, so it warns instead of only mirroring

// Each text in an example has a type that tells the chat how to use it: as a model for how to
// phrase and build the answer, or as a source of information to analyse. Texts saved before the
// type existed read as style, which is also the default for a new text.
type ExKind = "style" | "doc";
type ExText = { id: string; title: string; body: string; kind?: ExKind };
const KIND_LABEL: Record<ExKind, string> = { style: "דוגמה לסגנון", doc: "מסמך נלווה" };
const KIND_DESC: Record<ExKind, string> = { style: "כיצד לנסח ולבנות את התשובה", doc: "מקור מידע לניתוח התוכן" };
const KIND_ICON: Record<ExKind, LucideIcon> = { style: TextQuote, doc: BookOpen };
const kindOf = (t: ExText): ExKind => t.kind ?? "style";
type Example = { id: string; name: string; texts: ExText[]; edited: string };

const CHAT_WORD_LIMIT = 10000; // the most a question line can hold
const CHAT_WORD_SHOW = 1000;   // its counter stays out of the way below this
const countWords = (s: string) => {
  const t = s.trim();
  return t ? t.split(/\s+/).length : 0;
};
const fmtNum = (n: number) => n.toLocaleString("he-IL");
const uid = () => Math.random().toString(36).slice(2, 9);

const SEED_EXAMPLES: Example[] = [
  {
    id: "ex1",
    name: "פסקי דין בנזקי גוף",
    edited: "01/03/2025",
    texts: [
      {
        id: "t1",
        title: "פס״ד שמעוני נ׳ טשרניחובסקי",
        body: "בית המשפט דן בתביעת נזקי גוף שהוגשה בגין תאונת דרכים מיום 14.2.2023. התובעת, ילידת 1978, נפגעה בעת שנהגה ברכבה בצומת מרומזר. הנתבעת לא הגישה כתב הגנה במועד, ובקשתה להארכת מועד נדחתה בהחלטה מיום 3.5.2023.\n\nלאחר שעיינתי בחוות דעת המומחה הרפואי מטעם בית המשפט, ובשים לב לנכות התפקודית שנקבעה בשיעור 19%, מצאתי כי יש לקבל את התביעה בחלקה.",
      },
      { id: "t2", title: "חוות דעת רפואית", kind: "doc", body: "חוות דעת מומחה רפואי מטעם בית המשפט. הנפגעת סובלת מהגבלה בתנועות עמוד שדרה צווארי. נכות צמיתה בשיעור 10% לפי סעיף 37(5)(א)." },
    ],
  },
  {
    id: "ex2",
    name: "הודעות לצדדים לפני דיון",
    edited: "03/01/2025",
    texts: [
      {
        id: "t3",
        title: "טקסט 1",
        body: "לכבוד הצדדים — הנדון: דיון ההוכחות הקבוע ליום 19.5.2024. בית המשפט מבקש להפנות את תשומת לב הצדדים לכך שרשימת העדים תוגש לא יאוחר משבעה ימים לפני מועד הדיון.",
      },
    ],
  },
];

function ExamplesPanel({
  isDark, examples, onAdd, onUse, onEdit, onDelete,
}: {
  isDark: boolean;
  examples: Example[];
  onAdd: () => void;
  onUse: (ex: Example) => void;
  onEdit: (ex: Example) => void;
  onDelete: (ex: Example) => void;
}) {
  // The ⋮ menu is positioned fixed (anchored to the button) so it can open to the LEFT of the
  // dots and hang outside the panel without being clipped by its scroll container.
  const [menu, setMenu] = useState<{ id: string; top: number; right: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    // Close on an outside press only. Testing containment (rather than relying on
    // stopPropagation) matters: mousedown fires before click, so closing blindly here
    // unmounts the item and its click never lands — which is why the menu's own
    // עריכה/מחיקה did nothing.
    const close = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (menuRef.current?.contains(t as Node)) return;
      if (t instanceof Element && t.closest("[data-ex-menu-btn]")) return;
      setMenu(null);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("resize", close as unknown as EventListener);
    return () => { document.removeEventListener("mousedown", close); window.removeEventListener("resize", close as unknown as EventListener); };
  }, [menu]);

  const bg = isDark ? dk.surface : "white";
  const titleCol = isDark ? dk.text : c.text;
  const subCol = isDark ? dk.textMuted : c.textLight;
  const line = isDark ? dk.border : "#eef2f7";
  const openMenu = examples.find((e) => e.id === menu?.id);

  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: bg, borderLeft: `1px solid ${isDark ? dk.border : c.inputBorder}` }} dir="rtl">
      {/* same header box as the other two panels — same padding, same 32px line — so the three
          titles land on exactly the same baseline when you switch between them */}
      <div className="px-[18px] pt-4 pb-2">
        <div className="flex items-center gap-2 h-8">
        <span className="text-[16px] leading-[1.25]" style={{ color: subCol, fontFamily: "Noto Sans Hebrew, sans-serif" }}>דוגמאות</span>
        <div className="flex-1" />
        <button
          onClick={(e) => { e.stopPropagation(); onAdd(); }}
          className="size-6 flex items-center justify-center rounded transition-colors hover:bg-black/5"
          style={{ border: `1px solid ${isDark ? dk.border : c.border}`, color: isDark ? dk.textMuted : c.iconGray }}
          title="הוספת דוגמה חדשה"
        >
          <Plus size={14} />
        </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto docs-scroll" dir="ltr">
        <div className="px-3 pt-1 pb-3 flex flex-col gap-1.5" dir="rtl">
          {examples.length === 0 ? (
            <div className="px-4 pt-14 text-center" style={{ fontFamily: "Noto Sans Hebrew, sans-serif" }}>
              <FileText size={40} style={{ color: subCol, opacity: 0.35, margin: "0 auto 14px" }} />
              <p className="text-[13px] leading-relaxed" style={{ color: subCol }}>
                עוד לא נוספו דוגמאות. כדי להוסיף דוגמה חדשה, יש ללחוץ על כפתור הפלוס בחלקו העליון של החלון.
              </p>
              <p className="text-[13px] leading-relaxed mt-3" style={{ color: subCol }}>
                בכל דוגמה ניתן להזין עד {MAX_TEXTS} טקסטים, בהיקף כולל של 50 אלף מילים.
              </p>
            </div>
          ) : (
            examples.map((ex) => (
              <div
                key={ex.id}
                className="relative rounded-lg px-3 py-2.5 transition-colors hover:bg-black/[0.03] flex items-start gap-2"
                style={{ border: `1px solid ${isDark ? dk.border : "#e8eef7"}`, fontFamily: "Noto Sans Hebrew, sans-serif" }}
              >
                <button className="flex-1 min-w-0 text-right" onClick={() => onUse(ex)} title="שימוש בדוגמה">
                  <div className="text-[14px] truncate" style={{ color: titleCol }}>{ex.name}</div>
                  <div className="text-[12px] mt-0.5" style={{ color: subCol }}>עריכה אחרונה {ex.edited}</div>
                </button>
                <button
                  data-ex-menu-btn
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setMenu(menu?.id === ex.id ? null : { id: ex.id, top: r.bottom + 4, right: window.innerWidth - r.right });
                  }}
                  className="size-6 flex-none flex items-center justify-center rounded hover:bg-black/5 transition-colors"
                  style={{ color: isDark ? dk.textMuted : c.iconGray }}
                  title="פעולות"
                >
                  <MoreHorizontal size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ⋮ menu — opens to the left of the dots; icon leads each row (right side, RTL) */}
      {menu && openMenu && (
        <div
          dir="rtl"
          ref={menuRef}
          className="rounded-md overflow-hidden shadow-lg"
          style={{
            position: "fixed", top: menu.top, right: menu.right, zIndex: 55, minWidth: "168px",
            backgroundColor: bg, border: `1px solid ${isDark ? dk.border : c.border}`,
            fontFamily: "Noto Sans Hebrew, sans-serif",
          }}
        >
          {([
            { label: "שימוש בדוגמה", Icon: UseExampleIcon, act: () => onUse(openMenu), col: titleCol },
            { label: "עריכה", Icon: Pencil, act: () => onEdit(openMenu), col: titleCol },
            { label: "מחיקה", Icon: Trash2, act: () => onDelete(openMenu), col: RED },
          ] as const).map(({ label, Icon, act, col }, i) => (
            <button
              key={label}
              onClick={() => { setMenu(null); act(); }}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 text-[13px] hover:bg-black/5 transition-colors"
              style={{ color: col, borderTop: i ? `1px solid ${line}` : undefined }}
            >
              <Icon size={15} className="flex-none" />
              <span className="flex-1 text-right">{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ExampleModal({
  isDark, initial, onSave, onClose,
}: {
  isDark: boolean;
  initial: Example | null;
  onSave: (ex: Example) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [texts, setTexts] = useState<ExText[]>(
    initial?.texts.length ? initial.texts : [{ id: uid(), title: "טקסט 1", body: "", kind: "style" }]
  );
  const [active, setActive] = useState(0);
  const [renaming, setRenaming] = useState<number | null>(null);
  // the title as it was when renaming began — Esc, or leaving it empty, puts it back
  const [renameFrom, setRenameFrom] = useState("");
  const [pendingText, setPendingText] = useState<number | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [showRule, setShowRule] = useState(false);
  const [hoveredTab, setHoveredTab] = useState<number | null>(null);
  const [attempted, setAttempted] = useState(false);
  // the active tab's ⋯ menu: rename, type, delete
  const [tabMenu, setTabMenu] = useState(false);
  const tabMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!tabMenu) return;
    const close = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (tabMenuRef.current?.contains(t as Node)) return;
      if (t instanceof Element && t.closest("[data-tab-menu-btn]")) return;
      setTabMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [tabMenu]);
  // the field takes the caret when a text opens, ready for pasting
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const activeKind = texts[active]?.kind;
  useEffect(() => { fieldRef.current?.focus(); }, [active, activeKind]);
  const ruleRef = useRef<HTMLDivElement>(null);
  const ruleBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!showRule) return;
    // containment test, not a blind close — see the ⋮ menu: mousedown precedes click
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ruleRef.current?.contains(t) || ruleBtnRef.current?.contains(t)) return;
      setShowRule(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [showRule]);

  const surface = isDark ? dk.surface : "white";
  const textCol = isDark ? dk.text : c.text;
  const subCol = isDark ? dk.textMuted : c.textGray;
  const line = isDark ? dk.border : c.inputBorder;
  // Tabs: boxed and adjacent as in the Figma, sitting on top of the field. The active one
  // combines Vibe's blue underline with a תכלת fill. Hover is Vibe's --primary-background-hover-color.
  const titleCol = isDark ? dk.textMuted : c.textLight;
  // Tabs carry no fill in either state — the selected one is marked by Vibe's blue underline
  // alone, and a hairline separates neighbours.
  const hoverBg = isDark ? "rgba(200,214,229,0.08)" : c.hoverBg;

  const counts = texts.map((t) => countWords(t.body));
  const total = counts.reduce((a, b) => a + b, 0);
  const textsUsed = counts.filter((n) => n > 0).length;
  const over = total > MAX_WORDS;
  const near = !over && total >= MAX_WORDS * NEAR_FULL;
  const atTextLimit = texts.length >= MAX_TEXTS;

  // Save stays enabled, as it is in the live product. Validation is silent until the user
  // actually tries to save, then stays on and clears field by field as each is fixed.
  const nameMissing = attempted && !name.trim();
  const textMissing = attempted && total === 0;
  const saveBlocked = !name.trim() ? "יש להזין שם לדוגמה."
    : total === 0 ? "יש להזין טקסט בלפחות אחד המסכים."
    : over ? `לא ניתן לשמור בחריגה מהמכסה. יש להסיר ${fmtNum(total - MAX_WORDS)} מילים.`
    : "";

  const setBody = (i: number, v: string) =>
    setTexts((prev) => prev.map((t, k) => (k === i ? { ...t, body: v } : t)));
  const setKind = (i: number, k: ExKind) =>
    setTexts((prev) => prev.map((t, n) => (n === i ? { ...t, kind: k } : t)));
  const setTitle = (i: number, v: string) =>
    setTexts((prev) => prev.map((t, k) => (k === i ? { ...t, title: v } : t)));

  const addText = () => {
    if (atTextLimit) return;
    setTexts((prev) => [...prev, { id: uid(), title: `טקסט ${prev.length + 1}`, body: "", kind: "style" }]);
    setActive(texts.length);
  };
  const removeText = (i: number) => {
    if (texts.length === 1) { setBody(0, ""); return; }
    setTexts((prev) => prev.filter((_, k) => k !== i));
    setActive((a) => (a >= i && a > 0 ? a - 1 : a));
  };

  // The rename keeps its ✓/✕, as renaming a conversation in the history does in the product —
  // users already know it. Leaving the field leaves it open; Save then says what is missing.
  const renameRef = useRef<HTMLInputElement>(null);
  const [renameUnconfirmed, setRenameUnconfirmed] = useState(false);
  const startRename = (i: number) => { setRenameFrom(texts[i].title); setRenaming(i); setRenameUnconfirmed(false); };
  const endRename = (keep: boolean) => {
    if (renaming === null) return;
    setRenameUnconfirmed(false);
    if (!keep || !texts[renaming].title.trim()) setTitle(renaming, renameFrom);
    else setTitle(renaming, texts[renaming].title.trim());
    setRenaming(null);
  };

  // Only the ✕ closes the modal, never a click on the backdrop — and it asks first when
  // something would be lost.
  const [snapshot] = useState(() => JSON.stringify({ name, texts }));
  const dirty = JSON.stringify({ name, texts }) !== snapshot;
  const requestClose = () => { if (dirty) setConfirmLeave(true); else onClose(); };

  const save = () => {
    if (renaming !== null) {
      setRenameUnconfirmed(true);
      // back to the field with the caret at the end — no selection, so the red underline shows
      const el = renameRef.current;
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      return;
    }
    if (saveBlocked) { setAttempted(true); return; }
    onSave({
      id: initial?.id ?? uid(),
      name: name.trim(),
      texts: texts.filter((t) => t.body.trim()),
      edited: new Date().toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" }),
    });
  };

  const cur = texts[active] ? kindOf(texts[active]) : "style";
  // the active tab carries its type as a tag (icon + name ▾) that opens the type choice
  const [typeMenu, setTypeMenu] = useState(false);
  const typeMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!typeMenu) return;
    const close = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (typeMenuRef.current?.contains(t as Node)) return;
      if (t instanceof Element && t.closest("[data-type-tag]")) return;
      setTypeMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [typeMenu]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center" style={{ backgroundColor: "rgba(0,0,0,0.35)" }}>
      <div
        dir="rtl"
        className="flex flex-col rounded-lg overflow-hidden shadow-2xl"
        style={{
          width: "min(1100px, 92vw)", height: "min(760px, 88vh)",
          backgroundColor: surface, fontFamily: "Noto Sans Hebrew, sans-serif",
        }}
      >
        {/* header */}
        <div className="flex items-start px-6 pt-5 pb-4">
          <div className="flex-1 min-w-0">
            {/* pale title, as in the Figma — the work area carries the emphasis, not the chrome */}
            <div className="text-[18px]" style={{ color: textCol, fontWeight: 400 }}>
              {initial ? "עריכת דוגמה" : "הוספת דוגמה חדשה"}
            </div>
          </div>
          <button onClick={requestClose} className="size-7 flex-none flex items-center justify-center rounded hover:bg-black/5 transition-colors" style={{ color: subCol }} title="סגירה">
            <X size={18} />
          </button>
        </div>

        {/* name */}
        <div className="px-6 pb-1">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="הזינו שם לדוגמה"
            className="w-full px-3 py-2.5 text-[16px] outline-none transition-colors"
            style={{ border: `1px solid ${nameMissing ? RED : line}`, borderRadius: "4px", backgroundColor: surface, color: textCol }}
          />
        </div>

        {/* validation sits with the thing it is about — fixed height so nothing shifts */}
        <div className="px-6 pb-1 text-[12.5px]" style={{ color: RED, height: "20px", lineHeight: "16px" }}>
          {nameMissing ? "יש להזין שם לדוגמה" : ""}
        </div>

        {/* tabs — narrowed so five fit without scrolling */}
        <div className="px-6 flex items-stretch" style={{ height: "38px" }}>
          {texts.map((t, i) => {
            const on = i === active;
            return (
              <Fragment key={t.id}>
              {i > 0 && (
                <div className="flex-none self-end" style={{ width: "1px", height: "30px", marginBottom: "-1px", backgroundColor: line }} />
              )}
              <div
                onClick={() => setActive(i)}
                // the active tab only grows as far as its name and tag need (up to 296), its tag close to the right edge; others share the row up to 200
                className={`min-w-0 ${on ? "flex-initial max-w-[296px] ps-1 pe-3" : "flex-1 max-w-[200px] px-3"} cursor-pointer flex items-center gap-1.5 transition-colors relative`}
                style={{
                  // React-controlled, never written straight to the DOM: setting it imperatively
                  // in onMouseEnter left the grey stuck once a hovered tab became the active one
                  backgroundColor: !on && hoveredTab === i ? hoverBg : "transparent",
                  // longhands only — mixing the `border` shorthand with `borderBottom` let the
                  // shorthand win and the bottom edge came back, doubling the field's own border
                  borderTop: "none",
                  borderInlineStart: "none",
                  borderInlineEnd: "none",
                  borderBottom: on ? `2px solid ${c.primary}` : "none",
                  borderRadius: "4px 4px 0 0",
                  marginBottom: on ? "-1px" : 0,
                  color: on ? textCol : subCol,
                  fontWeight: on ? 500 : 400,
                }}
                onMouseEnter={() => setHoveredTab(i)}
                onMouseLeave={() => setHoveredTab((h) => (h === i ? null : h))}
              >
                {renaming === i ? (
                  <>
                    <input
                      ref={renameRef}
                      autoFocus
                      value={t.title}
                      onChange={(e) => setTitle(i, e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") endRename(true); if (e.key === "Escape") endRename(false); }}
                      onClick={(e) => e.stopPropagation()}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-right"
                      // turns red once Save was tried with the name still open
                      style={{ color: textCol, borderBottom: `1px solid ${renameUnconfirmed ? RED : subCol}` }}
                    />
                    <button
                      onClick={(e) => { e.stopPropagation(); endRename(true); }}
                      className="flex-none opacity-60 hover:opacity-100 transition-opacity"
                      style={{ color: subCol }}
                      title="אישור"
                    ><Check size={13} /></button>
                    <button
                      onClick={(e) => { e.stopPropagation(); endRename(false); }}
                      className="flex-none opacity-60 hover:opacity-100 transition-opacity"
                      style={{ color: subCol }}
                      title="ביטול"
                    ><X size={13} /></button>
                  </>
                ) : (
                  <>
                    {/* inactive tabs show the type by its icon only */}
                    {(t.kind || t.body) && !on && (() => { const Ic = KIND_ICON[kindOf(t)]; return <span title={KIND_LABEL[kindOf(t)]} className="flex-none flex"><Ic size={16} /></span>; })()}
                    {/* the active tab carries its type as a tag (icon inside) that opens the type
                        choice; other tabs keep only the icon */}
                    {on && (
                      <span className="relative flex-none flex">
                        <button
                          data-type-tag
                          onClick={(e) => { e.stopPropagation(); setTabMenu(false); setTypeMenu((v) => !v); }}
                          className="flex items-center gap-1 rounded px-1.5 text-[12px] transition-colors"
                          style={{ height: "24px", backgroundColor: typeMenu ? (isDark ? "rgba(0,115,234,0.24)" : "#d4e6fb") : (isDark ? "rgba(0,115,234,0.16)" : "#e6f0fc"), color: c.primary, fontWeight: 400 }}
                          title="שינוי סוג הטקסט"
                        >{(() => { const Ic = KIND_ICON[kindOf(t)]; return <Ic size={14} className="flex-none" />; })()}{kindOf(t) === "doc" ? "מסמך נלווה" : "סגנון"}<ChevronDown size={12} /></button>
                        {typeMenu && (
                          <div
                            ref={typeMenuRef}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute rounded-md overflow-hidden shadow-lg"
                            style={{ top: "calc(100% + 12px)", right: "-8px", zIndex: 10, width: "264px", backgroundColor: surface, border: `1px solid ${isDark ? dk.border : c.border}`, fontWeight: 400 }}
                          >
                            <div className="px-3 pt-2.5 pb-1 text-[12px]" style={{ color: subCol }}>סוג הטקסט</div>
                            {(["style", "doc"] as ExKind[]).map((k, n) => { const Ic = KIND_ICON[k]; return (
                              <button key={k} onClick={() => { setKind(i, k); setTypeMenu(false); }} className="w-full flex items-start gap-2.5 px-3 py-2.5 text-[13px] hover:bg-black/5 transition-colors text-right" style={{ color: textCol, borderTop: n ? `1px solid ${line}` : undefined }}>
                                <Ic size={16} className="flex-none mt-0.5" />
                                <span className="flex-1">
                                  <span className="block">{KIND_LABEL[k]}</span>
                                  <span className="block text-[12px] mt-0.5" style={{ color: subCol }}>{KIND_DESC[k]}</span>
                                </span>
                                <span className="flex-none w-4 mt-0.5" style={{ color: c.primary }}>{kindOf(t) === k && <Check size={16} />}</span>
                              </button>
                            ); })}
                          </div>
                        )}
                      </span>
                    )}
                    {/* a click on the active tab's name renames it; on any other tab it just switches */}
                    <span
                      onClick={on ? (e) => { e.stopPropagation(); setTabMenu(false); startRename(i); } : undefined}
                      className="flex-1 min-w-0 truncate text-[14px] text-right"
                      style={{ cursor: on ? "text" : undefined }}
                      title={on ? `${t.title}\nלחיצה לשינוי שם` : t.title}
                    >{t.title}</span>
                  </>
                )}
                {/* the text's actions sit in a ⋯ menu on the active tab, opening to its left */}
                {on && renaming !== i && (
                  <span className="relative flex-none flex">
                    <button
                      data-tab-menu-btn
                      onClick={(e) => { e.stopPropagation(); setTabMenu((v) => !v); }}
                      className="flex rounded transition-colors hover:bg-black/5"
                      style={{ color: subCol, backgroundColor: tabMenu ? hoverBg : undefined }}
                      title="פעולות"
                    ><MoreHorizontal size={16} /></button>
                    {tabMenu && (
                      <div
                        ref={tabMenuRef}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute rounded-md overflow-hidden shadow-lg"
                        style={{ top: "calc(100% + 12px)", right: "-8px", zIndex: 10, width: "168px", backgroundColor: surface, border: `1px solid ${isDark ? dk.border : c.border}`, fontWeight: 400 }}
                      >
                        <button onClick={() => { setTabMenu(false); startRename(i); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-[13px] hover:bg-black/5 transition-colors" style={{ color: textCol }}>
                          <Pencil size={16} className="flex-none" /><span className="flex-1 text-right">שינוי שם</span>
                        </button>
                        <button
                          // nothing to lose in an empty tab — only confirm when there is text
                          onClick={() => { setTabMenu(false); if (counts[i] === 0) removeText(i); else setPendingText(i); }}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 text-[13px] hover:bg-black/5 transition-colors"
                          style={{ color: RED }}
                        >
                          <Trash2 size={16} className="flex-none" /><span className="flex-1 text-right">מחיקת טקסט</span>
                        </button>
                      </div>
                    )}
                  </span>
                )}
              </div>
              </Fragment>
            );
          })}

          <div className="flex-none flex items-center px-1.5">
            <button
              onClick={addText}
              disabled={atTextLimit}
              className="size-7 flex items-center justify-center rounded transition-colors disabled:cursor-not-allowed"
              style={{ color: subCol, opacity: atTextLimit ? 0.4 : 1 }}
              onMouseEnter={(e) => { if (!atTextLimit) e.currentTarget.style.backgroundColor = hoverBg; }}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
              title={atTextLimit ? `לא ניתן להוסיף יותר מ־${MAX_TEXTS} טקסטים לדוגמה. כדי להוסיף טקסט חדש, יש למחוק אחד מהקיימים.` : "הוספת טקסט"}
            >
              <Plus size={15} />
            </button>
          </div>

          {/* no rail past the plus — the line stops where the tabs stop */}
          <div className="flex-1" />
        </div>

        {/* the field — the guidance lives inside it as a placeholder while it is empty */}
        <div className="px-6 flex-1 min-h-0 relative">
          {/* a new text is a style example by default; its type is changed from the tag in its tab */}
          <textarea
            ref={fieldRef}
            value={texts[active]?.body ?? ""}
            onChange={(e) => setBody(active, e.target.value)}
            placeholder={cur === "doc"
              ? "לכאן ניתן להדביק מסמך שהצ׳ט ישתמש בו כמקור מידע לניתוח התוכן"
              : "לכאן ניתן להדביק את הנוסח עליו תרצו שהצ׳ט יתבסס בבניית הדוגמה (ככל שתוסיפו יותר טקסטים, יש יותר סיכוי שהצ׳ט יקלע למה שאתם מחפשים)"}
            className="w-full h-full resize-none px-4 py-3 text-[14px] leading-relaxed outline-none transition-colors focus:border-[#0073ea] placeholder:text-[15px]"
            // top corners stay square where the tab strip meets it; the bottom two match the
            // name field's 4px so the two inputs read as one family
            style={{ border: `1px solid ${textMissing ? RED : line}`, borderRadius: "0 0 4px 4px", backgroundColor: surface, color: textCol }}
          />
        </div>

        {/* per-text count — bottom-left, outside the field */}
        {/* fixed height + line-height: a min-height alone still grew when the text appeared
            (12px inheriting the body's 1.72 line-height ≈ 20.6px), which nudged the field */}
        <div className="px-6 pt-1 text-[12px] flex items-start" style={{ height: "22px", lineHeight: "18px" }}>
          {/* the missing-text notice takes this row when there is nothing to count anywhere */}
          <span style={{ color: RED }}>
            {renameUnconfirmed && renaming !== null ? "יש לאשר את שם הטקסט לפני השמירה"
              : textMissing ? "יש להדביק טקסט אחד לפחות כדי לשמור" : ""}
          </span>
          <span className="flex-1" />
          <span style={{ color: subCol }}>{counts[active] > 0 ? `${fmtNum(counts[active])} מילים` : ""}</span>
        </div>

        {/* footer — quota counter pinned to the window's right edge, buttons at the left */}
        <div>
          <div className="flex items-start px-6 pt-0 pb-5 gap-3">
            <div className="flex-none text-right" style={{ width: "300px" }}>
              <div className="text-[13px] mb-1.5 whitespace-nowrap flex items-center gap-1.5 relative" style={{ color: over ? RED : subCol }}>
                <span>
                  {over ? (
                    <span style={{ fontWeight: 600 }}>חריגה של {fmtNum(total - MAX_WORDS)} מילים מהמכסה</span>
                  ) : (
                    <>
                      {/* what the user has entered reads dark; the ceiling stays muted */}
                      {/* counts texts that actually hold something — an empty tab is not a text,
                          and empty tabs are dropped on save anyway */}
                      <span style={{ color: textCol, fontWeight: 700 }}>{textsUsed}</span> מתוך {MAX_TEXTS} טקסטים
                      {" · "}
                      <span style={{ color: textCol, fontWeight: 700 }}>{fmtNum(total)}</span> מתוך {fmtNum(MAX_WORDS)} מילים
                    </>
                  )}
                </span>
                <span className="relative flex-none flex items-center">
                  <button
                    ref={ruleBtnRef}
                    onClick={() => setShowRule((v) => !v)}
                    className="flex items-center justify-center transition-opacity hover:opacity-100"
                    style={{ color: subCol, opacity: showRule ? 1 : 0.6, lineHeight: 0 }}
                    title="על המכסה"
                  ><Info size={14} /></button>

                  {showRule && (
                    <div
                      ref={ruleRef}
                      className="absolute shadow-lg px-3.5 py-2.5 text-[12.5px] leading-relaxed"
                      style={{
                        // the icon lands about three quarters down the popover, not at its middle
                        insetInlineStart: "calc(100% + 8px)", top: "50%", transform: "translateY(-90%)",
                        width: "270px", zIndex: 5, borderRadius: "4px",
                        backgroundColor: surface, border: `1px solid ${isDark ? dk.border : c.border}`,
                        color: subCol, fontWeight: 400, whiteSpace: "normal", textAlign: "right",
                      }}
                    >
                      בכל דוגמה ניתן להזין עד {MAX_TEXTS} טקסטים, בהיקף כולל של 50 אלף מילים.
                    </div>
                  )}
                </span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: isDark ? dk.border : "#eef1f7" }}>
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{ width: `${Math.min(100, (total / MAX_WORDS) * 100)}%`, backgroundColor: over ? RED : near ? AMBER : c.primary }}
                />
              </div>
            </div>

            <div className="flex-1" />

            <button
              onClick={requestClose}
              className="rounded-md px-5 py-2 text-[14px] transition-colors hover:bg-black/5 mt-4"
              style={{ border: `1px solid ${isDark ? dk.border : c.border}`, color: textCol }}
            >ביטול</button>
            <button
              onClick={save}
              className="rounded-md px-6 py-2 text-[14px] text-white transition-opacity hover:opacity-90 mt-4"
              style={{ backgroundColor: c.primary }}
            >שמירה</button>
          </div>
        </div>
      </div>

      {pendingText !== null && (
        <ConfirmDelete
          isDark={isDark}
          kind="טקסט"
          name={texts[pendingText]?.title ?? ""}
          onConfirm={() => { removeText(pendingText); setPendingText(null); }}
          onClose={() => setPendingText(null)}
        />
      )}

      {confirmLeave && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center" style={{ backgroundColor: "rgba(0,0,0,0.35)" }} onClick={() => setConfirmLeave(false)}>
          <div
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="rounded-lg shadow-2xl px-7 py-6 text-center"
            style={{ width: "min(420px, 90vw)", backgroundColor: surface, fontFamily: "Noto Sans Hebrew, sans-serif" }}
          >
            <div className="text-[15px]" style={{ color: titleCol }}>יציאה בלי שמירה</div>
            <div className="text-[16px] leading-relaxed mt-4" style={{ color: textCol }}>
              יש שינויים שלא נשמרו. לצאת בלי לשמור?
            </div>
            <div className="flex gap-3 justify-center mt-6">
              <button onClick={onClose} className="rounded-md px-7 py-2 text-[14px] transition-colors hover:bg-black/5" style={{ border: `1px solid ${isDark ? dk.border : c.border}`, color: textCol }}>יציאה בלי שמירה</button>
              <button onClick={() => setConfirmLeave(false)} className="rounded-md px-8 py-2 text-[14px] text-white transition-opacity hover:opacity-90" style={{ backgroundColor: c.primary }}>המשך עריכה</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// A one-time notice, not field validation: it says why the file wasn't taken in and waits to be closed,
// rather than sitting above the input and vanishing as soon as something is typed. Drawn as the
// design's attention toast, centred over the chat column just above the disclaimer footer.
function UploadLimitToast({ note, onClose, over }: { note: string; onClose: () => void; over?: boolean }) {
  return (
    // over the big writing window, when it's open, so a refused file is seen there too
    <div className={`absolute left-0 right-0 flex justify-center px-4 pointer-events-none ${over ? "z-[62]" : "z-[45]"}`} style={{ bottom: over ? 72 : FOOTER_HEIGHT + 12 }}>
      <div
        dir="rtl"
        role="alert"
        className="relative flex flex-col gap-2 rounded-lg p-4 pointer-events-auto"
        style={{ width: "min(480px, 100%)", backgroundColor: "#f4c3cb", filter: "drop-shadow(0px 2px 7.5px rgba(0,0,0,0.15))", color: c.text, fontFamily: "Noto Sans Hebrew, sans-serif" }}
      >
        <div className="flex items-center gap-2">
          <TriangleAlert size={20} style={{ color: c.iconGray, flexShrink: 0 }} />
          <span className="text-[18px] font-bold leading-[22px]">הקובץ גדול מדי</span>
        </div>
        <p className="text-[16px] leading-[20px]" style={{ paddingInlineStart: "16px" }}>{note}</p>
        <button
          onClick={onClose}
          className="absolute size-6 flex items-center justify-center rounded hover:bg-black/5 transition-colors"
          style={{ top: "6px", left: "6px", color: c.text }}
          title="סגירה"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

function ConfirmDelete({ isDark, kind, name, onConfirm, onClose }: { isDark: boolean; kind: "דוגמה" | "טקסט" | "שיחה"; name: string; onConfirm: () => void; onClose: () => void }) {
  const surface = isDark ? dk.surface : "white";
  const textCol = isDark ? dk.text : c.text;
  const subCol = isDark ? dk.textMuted : c.textLight;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center" style={{ backgroundColor: "rgba(0,0,0,0.35)" }} onClick={onClose}>
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="rounded-lg shadow-2xl px-7 py-6 text-center"
        style={{ width: "min(420px, 90vw)", backgroundColor: surface, fontFamily: "Noto Sans Hebrew, sans-serif" }}
      >
        <div className="text-[15px]" style={{ color: subCol }}>מחיקת {kind}</div>
        <div className="text-[16px] leading-relaxed mt-4" style={{ color: textCol }}>
          למחוק את ה{kind} ׳{name}׳?
        </div>
        <div className="flex gap-3 justify-center mt-6">
          <button onClick={onClose} className="rounded-md px-7 py-2 text-[14px] transition-colors hover:bg-black/5" style={{ border: `1px solid ${isDark ? dk.border : c.border}`, color: textCol }}>ביטול</button>
          <button onClick={onConfirm} className="rounded-md px-8 py-2 text-[14px] text-white transition-opacity hover:opacity-90" style={{ backgroundColor: c.primary }}>אישור</button>
        </div>
      </div>
    </div>
  );
}

export default function MishpatPage() {
  // /mishpat/dev shows the same page with the development version's input menu
  const path = usePathname() ?? "";
  const dev = path.endsWith("/dev");
  // /mishpat/v1: the reduced first version for development (Hanna, 2026-11-24): no detailed prompts
  // or question, no ratings, no swapping case details for fields, search by content only, and the
  // prompt editor opens as a window instead of the wide layout beside the table
  const lite = path.endsWith("/v1");
  const [isPanelOpen, setIsPanelOpen] = useState(false);     // documents
  // The case documents and their selection — held here so the selection survives closing the panel.
  const [docs, setDocs] = useState(() => (dev || lite ? initialDocs : PANEL_DOCS));
  const [histData, setHistData] = useState<HistGroup[]>(() => (lite ? HISTORY_GROUPS.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, detailed: false })) })) : HISTORY_GROUPS));
  // A finished check joins the conversations of היום, marked so it reads as a run, not a chat.
  const addProofToHistory = (title: string) =>
    setHistData((d) => d.map((g) => (g.label === "היום"
      ? { ...g, items: [{ id: `p-${Date.now()}`, title, cases: CURRENT_CASES, proof: true }, ...g.items] }
      : g)));
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isExamplesOpen, setIsExamplesOpen] = useState(false);
  // /v1 only: the product's "שאלות מועדפות" tab, shown under דוגמאות for dev (Hanna, 2026-12-13)
  const [isFavQOpen, setIsFavQOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [convKey, setConvKey] = useState(0);
  const [vw, setVw] = useState(1280);
  // History defaults to the open case. Turning it off is remembered while this conversation lasts —
  // it lives here rather than in the panel so closing and reopening the panel doesn't undo the
  // choice; a new conversation puts the default back.
  const [histCaseOnly, setHistCaseOnly] = useState(HAS_SCOPED_HISTORY);

  // Examples (דוגמאות) — the panel list, the open editor, the pending delete, and the save toast
  const [examples, setExamples] = useState<Example[]>(SEED_EXAMPLES);
  const [editing, setEditing] = useState<{ ex: Example | null } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Example | null>(null);
  const [inUse, setInUse] = useState<Example | null>(null);

  // Prompts (מאגר הפרומפטים) — one library in place of the three separate pools.
  // The rail's bookmark used to be the old favourite-questions list; it opens this now.
  const [isPromptsOpen, setIsPromptsOpen] = useState(false);
  const [prompts, setPrompts] = useState<Prompt[]>(seedPrompts);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [promptEdit, setPromptEdit] = useState<{ initial: Partial<Prompt> | null; mode: "new" | "edit" | "fork" | "fromMessage" | "admin"; copy?: boolean } | null>(null);
  const [promptShare, setPromptShare] = useState<(Partial<Prompt> & { body: string }) | null>(null);
  const [promptDelete, setPromptDelete] = useState<Prompt | null>(null);
  // An admin manages the library for everyone from the table's row menu: system prompt, edit the
  // original, delete with a confirmation (2026-12-20 meeting). No on/off switch: dev asked to keep it simple.
  const [adminDelete, setAdminDelete] = useState<Prompt | null>(null);
  const [removeReason, setRemoveReason] = useState(""); // optional, shown to whoever kept the prompt
  const [adminSystem, setAdminSystem] = useState<Prompt | null>(null); // waiting on its confirmation
  // The prompts table (the documents screen's layout): a row opens its prompt in an editor to the
  // table's left, where the documents screen opens the PDF. `promptPane` is that editor.
  const [promptPane, setPromptPane] = useState<{ initial: Partial<Prompt> | null; mode: "new" | "edit" | "fork" | "admin"; copy?: boolean } | null>(null);
  // the prompt last open in the editor: its row keeps a faint mark once the editor closes
  const [lastPromptId, setLastPromptId] = useState<string | null>(null);
  const paneId = promptPane?.initial?.id ?? null;
  if (paneId && paneId !== lastPromptId) setLastPromptId(paneId); // follows the editor, set while rendering
  const [promptsFocus, setPromptsFocus] = useState(false);   // table expanded to the full width
  // null = the default: the table takes the screen and leaves an A4-wide area on its left for the
  // chat or the prompt editor, as the documents screen leaves for the PDF (Hanna, 2026-11-08)
  const [promptsWUser, setPromptsW] = useState<number | null>(null);
  const [promptsMin, setPromptsMin] = useState(520); // the table reports the width that shows all its filters
  const [barText, setBarText] = useState(""); // the floating chat's one-line bar
  const [promptsResizing, setPromptsResizing] = useState(false);
  const [promptPaneWide, setPromptPaneWide] = useState(false); // editor expanded; the chat floats over it
  const [promptPaneW, setPromptPaneW] = useState(560);         // the editor's width, dragged from its left edge
  // The chat floats over the editor when there isn't room for both — the documents screen's
  // behaviour: a window that can be dragged, minimised to a bar, or docked back.
  const [chatPos, setChatPos] = useState<{ x: number; y: number } | null>(null); // null = bottom-left
  // a floating chat starts as a bar, so the editor it floats over (and its save buttons) stay in view
  const [chatMin, setChatMin] = useState(true);
  const rowRef = useRef<HTMLDivElement>(null);
  const chatBoxRef = useRef<HTMLDivElement>(null);
  // A detailed prompt is too long for the question line, so it opens in the detailed question
  const [draftReplace, setDraftReplace] = useState<Prompt | null>(null); // a detailed prompt waiting on the draft's replacement
  const [detailedLoad, setDetailedLoad] = useState<{ parts: PromptPart[]; guidelines: string; n: number; promptId?: string; userNotes?: string }>({ parts: [], guidelines: "", n: 0 });
  // The question line lives inside ChatArea, so an insert is passed down as a bumped counter
  // rather than as lifted state — the chat keeps owning what the user has typed.
  const [insert, setInsert] = useState<{ text: string; n: number; promptId?: string; userNotes?: string }>({ text: "", n: 0 });
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  // Responsive breakpoints
  const BOTH_MIN = 1080; // >= : both side panels may be open together (push)
  const CHAT_ONLY = 760; // <  : drawer mode — a panel overlays the chat (ChatGPT-style)
  const canBoth = vw >= BOTH_MIN;
  const narrow = vw < CHAT_ONLY;

  useEffect(() => {
    const update = () => setVw(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // On crossing INTO narrow (below CHAT_ONLY), default to closed — a drawer opens only on an explicit click.
  const prevNarrow = useRef(false);
  useEffect(() => {
    const nowNarrow = vw < CHAT_ONLY;
    if (nowNarrow && !prevNarrow.current) {
      setIsPanelOpen(false);
      setIsHistoryOpen(false);
      setIsExamplesOpen(false);
      setIsPromptsOpen(false);
    }
    prevNarrow.current = nowNarrow;
    // When both can't fit, keep only one open — and do NOT auto-restore when the window grows again.
    if (vw < BOTH_MIN && isPanelOpen && (isHistoryOpen || isExamplesOpen || isPromptsOpen || isFavQOpen)) { setIsHistoryOpen(false); setIsExamplesOpen(false); setIsPromptsOpen(false); setIsFavQOpen(false); }
  }, [vw, isPanelOpen, isHistoryOpen, isExamplesOpen, isPromptsOpen, isFavQOpen]);

  // Exclusive when there isn't room for both: opening one closes the other.
  // History and examples share the right-hand slot, so they always close each other.
  const toggleDocs = () =>
    setIsPanelOpen((v) => { const nv = !v; if (nv && vw < BOTH_MIN) { setIsHistoryOpen(false); setIsExamplesOpen(false); setIsPromptsOpen(false); setIsFavQOpen(false); } return nv; });
  const toggleHistory = () =>
    setIsHistoryOpen((v) => { const nv = !v; if (nv) { setIsExamplesOpen(false); setIsPromptsOpen(false); setIsFavQOpen(false); if (vw < BOTH_MIN) setIsPanelOpen(false); } return nv; });
  const toggleExamples = () =>
    setIsExamplesOpen((v) => { const nv = !v; if (nv) { setIsHistoryOpen(false); setIsPromptsOpen(false); setIsFavQOpen(false); if (vw < BOTH_MIN) setIsPanelOpen(false); } return nv; });
  const toggleFavQ = () =>
    setIsFavQOpen((v) => { const nv = !v; if (nv) { setIsHistoryOpen(false); setIsExamplesOpen(false); setIsPromptsOpen(false); if (vw < BOTH_MIN) setIsPanelOpen(false); } return nv; });
  const togglePrompts = () => {
    // the table always opens on its own, without an editor left over from last time
    setPromptPane(null); setLastPromptId(null); setPromptsFocus(false); setPromptPaneWide(false);
    setIsPromptsOpen((v) => { const nv = !v; if (nv) { setIsHistoryOpen(false); setIsExamplesOpen(false); setIsFavQOpen(false); if (vw < BOTH_MIN) setIsPanelOpen(false); } return nv; });
  };

  const saveExample = (ex: Example) => {
    setExamples((prev) => (prev.some((p) => p.id === ex.id) ? prev.map((p) => (p.id === ex.id ? ex : p)) : [ex, ...prev]));
    setEditing(null);
    setToast("הדוגמה נשמרה");
  };

  // The uses counter is global and counts the insert, not the send — it's a popularity
  // signal, so an insert the user then rewrites still says the prompt was worth reaching for.
  // A saved question needs a name — the library is searched by name — so one is proposed
  // from the opening words rather than asking for it before anything is on screen.
  const autoName = (q: string) => { const w = q.trim().split(/\s+/); return w.slice(0, 6).join(" ") + (w.length > 6 ? "…" : ""); };
  const insertPrompt = (text: string, promptId?: string, userNotes?: string) => setInsert((v) => ({ text, n: v.n + 1, promptId, userNotes }));
  const loadDetailed = (pr: Prompt) => {
    setPrompts((prev) => prev.map((x) => (x.id === pr.id ? { ...x, uses: x.uses + 1 } : x)));
    setDetailedLoad((v) => ({ parts: pr.parts!, guidelines: pr.guidelines ?? "", n: v.n + 1, promptId: pr.id, userNotes: pr.userNotes }));
    setLibraryOpen(false);
  };
  const applyPrompt = (pr: Prompt) => {
    // a detailed prompt takes the draft's place, so a draft that's there is asked about first
    // the development version has no detailed question, so a detailed prompt goes in the question line written out
    if (pr.parts && dev) { setPrompts((prev) => prev.map((x) => (x.id === pr.id ? { ...x, uses: x.uses + 1 } : x))); insertPrompt(partsToText(pr.parts, pr.guidelines), pr.id, pr.userNotes); setLibraryOpen(false); return; }
    if (pr.parts) { if (hasDetailedDraft()) setDraftReplace(pr); else loadDetailed(pr); return; }
    setPrompts((prev) => prev.map((x) => (x.id === pr.id ? { ...x, uses: x.uses + 1 } : x)));
    // an example already in use fills the prompt's [דוגמה]
    insertPrompt(inUse ? pr.body.replaceAll(`[${EXAMPLE_FIELD}]`, inUse.name) : pr.body, pr.id, pr.userNotes);
    setLibraryOpen(false);
  };
  // using a prompt puts it straight into the input, where it's checked and edited before it's sent
  // (with the editor beside the table, the chat floats as a bar, so it opens to show it)
  const openUse = (pr: Prompt) => { if (pr.removed) { openPromptPane(pr); return; } applyPrompt(pr); setChatMin(false); };
  // a prompt removed from the library stays only while it's saved or pinned; letting go of both drops it
  const toggleFav = (id: string) => setPrompts((prev) => prev.flatMap((x) => (x.id !== id ? [x] : x.removed && x.fav && !x.pinned ? [] : [{ ...x, fav: !x.fav }])));
  const togglePin = (id: string) => setPrompts((prev) => prev.flatMap((x) => (x.id !== id ? [x] : x.removed && x.pinned && !x.fav ? [] : [{ ...x, pinned: x.pinned ? undefined : Date.now() }])));
  const unfavRemoved = (id: string) => {
    setPrompts((prev) => prev.flatMap((x) => (x.id !== id ? [x] : x.pinned ? [{ ...x, fav: false }] : [])));
    setPromptPane(null); setPromptEdit(null);
    setToast("הפרומפט הוסר מהמועדפים");
  };
  // A rating is cast once: there is no second click to change it, so the stars lock after the first.
  const ratePrompt = (id: string, n: number) =>
    setPrompts((prev) => prev.map((x) => (x.id === id && x.myRating === null
      ? { ...x, myRating: n, ratingSum: x.ratingSum + n, ratingCount: x.ratingCount + 1 } : x)));
  // Saving can carry a share with it. Two prompts come out of it: mine, which stays mine, and
  // the copy that goes to everyone under the name I chose — the same two objects the separate
  // share screen produces, just decided in one place.
  const savePrompt = (pr: Prompt, share?: { anon: boolean }) => {
    setPrompts((prev) => {
      const next = prev.some((x) => x.id === pr.id) ? prev.map((x) => (x.id === pr.id ? pr : x)) : [pr, ...prev];
      if (!share) return next;
      return [{
        ...pr, id: Math.random().toString(36).slice(2, 9), source: "shared" as const,
        author: share.anon ? "אנונימי" : ME, authorRole: share.anon ? undefined : MY_ROLE,
        fav: false, uses: 0, ratingSum: 0, ratingCount: 0, myRating: null,
      }, ...next];
    });
    setPromptEdit(null);
    setToast(share ? "הפרומפט נשמר ושותף למאגר" : pr.fav ? "הפרומפט נשמר במועדפים" : "הפרומפט נשמר");
  };
  // Saving from the side editor keeps it open on what was saved — for a fork that's the new copy,
  // so the row the reader lands on is theirs.
  const savePanePrompt = (pr: Prompt, share?: { anon: boolean }) => {
    // the editor holds a snapshot; a bookmark or a rating given while it was open still stands
    const cur = prompts.find((x) => x.id === pr.id);
    if (cur) pr = { ...pr, uses: cur.uses, ratingSum: cur.ratingSum, ratingCount: cur.ratingCount, myRating: cur.myRating };
    savePrompt(pr, share);
    setPromptPane((p) => ({ initial: pr, mode: p?.mode === "admin" ? "admin" : "edit" }));
  };
  // only in the reduced version for now (Hanna, 2026-12-20)
  const adminActions = IS_ADMIN && lite ? {
    onSystem: (pr: Prompt) => setAdminSystem(pr),
    onEdit: (pr: Prompt) => {
      if (pr.source === "mine") { openPromptPane(pr); return; }
      if (lite) { setPromptEdit({ initial: pr, mode: "admin" }); return; }
      setPromptsFocus(false); setChatMin(true); setChatPos(null);
      setPromptPane({ initial: pr, mode: "admin" });
    },
    onDelete: (pr: Prompt) => setAdminDelete(pr),
  } : undefined;
  // Confirmed first, then a toast, like deleting a prompt: no undo in the toast (Hanna, 2026-12-20)
  const makeSystem = (pr: Prompt) => {
    // a system prompt entirely: no author left on it
    const sys = (x: Prompt): Prompt => ({ ...x, source: "system", author: null, authorRole: undefined });
    setPrompts((prev) => prev.map((x) => (x.id === pr.id ? sys(x) : x)));
    setPromptPane((p) => (p?.initial?.id === pr.id ? { ...p, initial: sys(p.initial as Prompt) } : p));
    setToast("הפרומפט הוגדר כפרומפט מערכת");
  };
  const openPromptPane = (pr: Prompt) => {
    if (lite) { setPromptEdit({ initial: pr, mode: pr.source === "mine" ? "edit" : "fork" }); return; }
    setPromptsFocus(false);
    // the chat waits as a one-line bar over the editor, so it doesn't cover the form (Hanna, 2026-11-08)
    setChatMin(true); setChatPos(null);
    setPromptPane({ initial: pr, mode: pr.source === "mine" ? "edit" : "fork" });
  };
  const doShare = (pr: Prompt, mine?: Prompt) => {
    setPrompts((prev) => (mine ? [mine, pr, ...prev] : [pr, ...prev]));
    setPromptShare(null);
    setToast(mine ? "הפרומפט נשמר ושותף למאגר" : "הפרומפט שותף למאגר");
  };

  const topIcons = [
    { Icon: Clock, label: "היסטוריה" },
    // the library icon, the same one on the panel's button — a star would have said
    // "favourites", which is only one part of what the panel holds
    { Icon: LibraryBig, label: "פרומפטים" },
    { Icon: Paperclip, label: "דוגמאות" },
    // /v1: in the release it takes the library's place; here it sits under דוגמאות so dev sees both
    ...(lite ? [{ Icon: Bookmark, label: "שאלות מועדפות" }] : []),
  ];
  const iconCol = isDark ? dk.textMuted : c.iconGray;
  const sidebarBg = isDark ? dk.surface : "white";

  // Prompts table + editor. The editor sits between the chat and the table while the chat keeps
  // a usable width; past that (or when the editor is expanded) the chat floats over the editor.
  const BAR_W = 60; // right icon bar (Hanna, 2026-12-13: 55 felt cramped; same as /lab)
  const docsW = isPanelOpen && !narrow ? 300 : 40;
  const A4_W = 840; // the left area: the PDF shown a little larger than its full page (Hanna, 2026-11-09)
  const promptsMax = vw - BAR_W - docsW - 380;
  const promptsW = Math.min(promptsMax, Math.max(promptsMin, promptsWUser ?? Math.max(640, vw - BAR_W - docsW - A4_W)));
  const paneOpen = !narrow && isPromptsOpen && !!promptPane;
  const chatRoom = vw - BAR_W - docsW - promptsW - promptPaneW;
  const chatFloat = paneOpen && (promptPaneWide || chatRoom < 420);
  const canDock = vw - BAR_W - docsW - promptsW - 430 >= 380;
  const dockChat = () => {
    setPromptPaneWide(false); setChatPos(null); setChatMin(true);
    setPromptPaneW((w) => Math.min(w, vw - BAR_W - docsW - promptsW - 430));
  };
  const startChatDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const row = rowRef.current?.getBoundingClientRect();
    const box = chatBoxRef.current?.getBoundingClientRect();
    if (!row || !box) return;
    const offX = e.clientX - box.left, offY = e.clientY - box.top;
    const onMove = (ev: MouseEvent) => setChatPos({
      x: Math.max(0, Math.min(row.width - box.width, ev.clientX - row.left - offX)),
      y: Math.max(0, Math.min(row.height - 40, ev.clientY - row.top - offY)),
    });
    const onUp = () => { document.removeEventListener("mousemove", onMove); document.removeEventListener("mouseup", onUp); document.body.style.userSelect = ""; };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.userSelect = "none";
  };
  const startPaneResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const right = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().right;
    setPromptPaneWide(false);
    const onMove = (ev: MouseEvent) => setPromptPaneW(Math.max(380, Math.min(right - docsW, right - ev.clientX)));
    const onUp = () => { document.removeEventListener("mousemove", onMove); document.removeEventListener("mouseup", onUp); document.body.style.userSelect = ""; };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.userSelect = "none";
  };
  const promptPaneLive = promptPane?.initial?.id ? prompts.find((x) => x.id === promptPane.initial!.id) : undefined;
  const promptPaneEl = promptPane && (promptPaneLive?.removed && !promptPane.copy ? (
    <PromptRemoved pane pr={promptPaneLive} isDark={isDark} onUnfav={() => unfavRemoved(promptPaneLive.id)}
      onFork={() => setPromptPane({ initial: promptPaneLive, mode: "fork", copy: true })} onClose={() => setPromptPane(null)} />
  ) : (
    <PromptEditor
      key={`${promptPane.initial?.id ?? "new"}-${promptPane.mode}-${promptPane.copy ? "copy" : ""}-${promptPane.initial?.parts ? "c" : "s"}`}
      pane
      isDark={isDark}
      initial={promptPane.initial}
      mode={promptPane.mode}
      live={promptPaneLive}
      onSave={savePanePrompt}
      onClose={() => { setPromptPane(null); setPromptPaneWide(false); }}
      onUse={(pr) => { applyPrompt(pr); setChatMin(false); }}
      expanded={promptPaneWide}
      onToggleExpand={() => setPromptPaneWide((v) => !v)}
      onRate={promptPaneLive ? (n) => ratePrompt(promptPaneLive.id, n) : undefined}
    />
  ));
  const startPromptsResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setPromptsResizing(true);
    // 520 keeps the narrow table's fixed columns from crushing the name; the chat keeps ~380px
    const onMove = (ev: MouseEvent) => setPromptsW(Math.min(vw - BAR_W - docsW - 380, Math.max(promptsMin, window.innerWidth - BAR_W - ev.clientX)));
    const onUp = () => {
      setPromptsResizing(false);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.userSelect = "";
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.userSelect = "none";
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" style={{ backgroundColor: isDark ? dk.bg : "white" }}>
      <AppHeader isDark={isDark} onToggleDark={() => setIsDark((v) => !v)} />

      <div ref={rowRef} className="absolute top-12 bottom-0 left-0 right-0 flex" dir="ltr">
        {/* ── LEFT: Documents — column that PUSHES the chat (push mode); a 40px rail launcher in drawer mode ── */}
        <div
          className="relative flex-shrink-0 transition-all duration-300"
          style={{ width: isPanelOpen && !narrow ? "300px" : "40px", overflow: "visible", boxShadow: "0px 1px 2px rgba(0,0,0,0.3),0px 1px 3px 1px rgba(0,0,0,0.15)",
            // thin grey line between the documents and the chat, the toggle sits on it (Hanna, 2026-12-13; all versions since 2026-12-20)
            borderRight: `1px solid ${isDark ? dk.border : "#dcdee8"}` }}
        >
          <div className="absolute inset-0 overflow-y-auto docs-scroll" style={{ overflowX: "visible" }}>
            {isPanelOpen && !narrow ? <DocumentPanelOpen isDark={isDark} docs={docs} setDocs={setDocs} /> : <DocumentPanelClosed isDark={isDark} />}
          </div>

          {/* Toggle button */}
          <button
            onClick={toggleDocs}
            className="absolute z-20 size-6 flex items-center justify-center rounded-full bg-white shadow-md hover:bg-gray-50 transition-colors"
            style={{ border: `1px solid ${c.border}`, top: "88px", right: "-12px" }}
            title={isPanelOpen ? "סגור מסמכים" : "פתח מסמכים"}
          >
            {isPanelOpen
              ? <ChevronLeft size={16} style={{ color: c.iconGray }} />
              : <ChevronRight size={16} style={{ color: c.iconGray }} />}
          </button>
        </div>

        {/* ── CHAT: flex-1 + min-w-0; hosts the drawer overlays in narrow mode. With the prompt editor
            open and no room beside it, the same element becomes a floating window over the editor
            (same element, so the conversation survives the switch). ── */}
        <div
          ref={chatBoxRef}
          className={chatFloat ? "absolute z-40 flex flex-col rounded-xl overflow-hidden" : "flex-1 flex flex-col min-w-0 relative"}
          style={chatFloat ? {
            ...(chatPos ? { left: chatPos.x, top: chatPos.y } : { left: docsW + 12, bottom: 76 }),
            width: chatMin ? 360 : 420, height: chatMin ? "auto" : "min(560px, calc(100% - 32px))",
            ...(chatMin
              ? { overflow: "visible" }
              : { border: `1px solid ${isDark ? dk.border : c.border}`, backgroundColor: isDark ? dk.bg : "white", boxShadow: "0 10px 34px rgba(0,0,0,0.22)" }),
          } : undefined}
        >
          {/* minimised, the floating chat is the documents screen's one-line question bar: send, the
              question, enlarge, dock, and a grip (Hanna, 2026-11-08). A question typed here opens the
              chat with it in the question line. */}
          {chatFloat && chatMin && (() => {
            const barBtn = (onClick: () => void, title: string, node: React.ReactNode) => (
              <button onClick={onClick} title={title} className="size-7 flex items-center justify-center rounded-md flex-shrink-0 transition-colors hover:bg-[#e3edfb]" style={{ color: isDark ? dk.textMuted : c.iconGray }}>
                {node}
              </button>
            );
            const go = () => { if (barText.trim()) insertPrompt(barText.trim()); setBarText(""); setChatMin(false); };
            return (
              <div className="w-full flex items-end gap-1 rounded-xl border px-2 py-1.5" dir="ltr"
                style={{ borderColor: c.primary, backgroundColor: isDark ? dk.input : "#eef4ff", boxShadow: "0 4px 16px rgba(0,115,234,0.18)" }}>
                <button onClick={go} title="שליחת שאלה" className="size-8 flex items-center justify-center rounded-md border flex-shrink-0 transition-colors hover:bg-[#e0ecfd]" style={{ color: c.primary, borderColor: c.primary }}>
                  <ArrowUp size={17} />
                </button>
                <textarea
                  rows={1} dir="rtl" value={barText} onChange={(e) => setBarText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }}
                  placeholder="איך אפשר לעזור?"
                  className="flex-1 bg-transparent outline-none text-right text-[15px] resize-none leading-6 py-1"
                  style={{ color: isDark ? dk.text : c.darkBlue, fontFamily: "Noto Sans Hebrew, sans-serif", minHeight: "24px", maxHeight: "140px" }}
                />
                {barBtn(() => setChatMin(false), "הגדלת חלון הצ׳אט", <ChevronUp size={17} />)}
                {canDock && barBtn(dockChat, "עיגון הצ׳אט כטור", <Maximize2 size={15} />)}
                <div onMouseDown={startChatDrag} title="גרירת השורה" className="size-7 flex items-center justify-center flex-shrink-0 cursor-move" style={{ color: isDark ? dk.textMuted : c.textLight }}>
                  <GripVertical size={16} />
                </div>
              </div>
            );
          })()}
          {chatFloat && !chatMin && (
            <div onMouseDown={startChatDrag} dir="rtl" className="flex items-center gap-1 px-2.5 flex-shrink-0 cursor-move select-none" style={{ height: "38px", backgroundColor: isDark ? dk.surface : "#f1f3f7", borderBottom: chatMin ? "none" : `1px solid ${isDark ? dk.border : "#e2e6ee"}` }}>
              <GripHorizontal size={16} style={{ color: isDark ? dk.textMuted : c.textLight }} />
              <span className="flex-1 text-[13px]" style={{ color: isDark ? dk.text : c.text, fontFamily: "Noto Sans Hebrew, sans-serif" }}>צ׳אט</span>
              <button onMouseDown={(e) => e.stopPropagation()} onClick={() => setChatMin((v) => !v)} title={chatMin ? "פתיחת הצ׳אט" : "מזעור לשורה"} className="size-7 flex items-center justify-center rounded-md hover:bg-black/5" style={{ color: c.iconGray }}>
                {chatMin ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {canDock && (
                <button onMouseDown={(e) => e.stopPropagation()} onClick={dockChat} title="עיגון הצ׳אט למקומו (העורך יישאר פתוח)" className="size-7 flex items-center justify-center rounded-md hover:bg-black/5" style={{ color: c.iconGray }}>
                  <Maximize2 size={15} />
                </button>
              )}
            </div>
          )}
        <div className="flex-1 flex min-w-0 min-h-0 relative" style={{ paddingBottom: chatFloat ? 0 : FOOTER_HEIGHT, display: chatFloat && chatMin ? "none" : undefined }}>
          <ChatArea
            dev={dev || lite} // the reduced version has the modes the users have today (Hanna, 2026-11-24)
            lite={lite}
            isDark={isDark}
            conversationKey={convKey}
            onProofDone={addProofToHistory}
            inUseName={inUse?.name ?? null}
            onClearInUse={() => setInUse(null)}
            insert={insert}
            onSaveQuestion={(q) => setPromptEdit({ initial: { name: autoName(q), body: q }, mode: "fromMessage" })}
            onShareQuestion={(q) => setPromptShare({ name: autoName(q), body: q })}
            onSaveDetailed={(pr, share) => {
              setPrompts((prev) => [
                ...(share ? [{
                  ...share.copy, id: Math.random().toString(36).slice(2, 9), source: "shared" as const,
                  author: share.anon ? "אנונימי" : ME, authorRole: share.anon ? undefined : MY_ROLE, uses: 0,
                }] : []),
                pr, ...prev,
              ]);
              setToast(share ? "השאלה נשמרה בספרייה שלך ושותפה" : "השאלה נשמרה בספרייה שלך");
            }}
            loadDetailed={detailedLoad}
            rateInfo={lite ? undefined : (id) => { const pr = prompts.find((x) => x.id === id); return pr && pr.source !== "mine" ? { name: pr.name, myRating: pr.myRating } : null; }}
            onRatePrompt={ratePrompt}
          />

          {/* Drawer backdrop (narrow, any panel open) — click to dismiss → back to typing */}
          {narrow && (isPanelOpen || isHistoryOpen || isExamplesOpen || isPromptsOpen) && (
            <div
              onClick={() => { setIsPanelOpen(false); setIsHistoryOpen(false); setIsExamplesOpen(false); setIsPromptsOpen(false); }}
              className="absolute inset-0 z-30"
              style={{ backgroundColor: "rgba(0,0,0,0.28)" }}
            />
          )}

          {/* Documents drawer (narrow) — overlays from the left */}
          {narrow && isPanelOpen && (
            <div className="absolute top-0 bottom-0 left-0 z-40" style={{ width: "300px", maxWidth: "85%", backgroundColor: isDark ? dk.surface : "white" }}>
              <div className="absolute inset-0 overflow-y-auto docs-scroll"><DocumentPanelOpen isDark={isDark} docs={docs} setDocs={setDocs} /></div>
              <button onClick={() => setIsPanelOpen(false)} className="absolute z-50 size-6 flex items-center justify-center rounded-full bg-white shadow" style={{ top: "8px", right: "8px", border: `1px solid ${c.border}` }} title="סגור">
                <X size={14} style={{ color: c.iconGray }} />
              </button>
            </div>
          )}

          {/* History drawer (narrow) — overlays from the right */}
          {narrow && isHistoryOpen && (
            <div className="absolute top-0 bottom-0 right-0 z-40" style={{ width: `${HISTORY_WIDTH}px`, maxWidth: "85%", backgroundColor: isDark ? dk.surface : "white" }}>
              {/* the panel's own header control closes it — no floating X on top of it */}
              <HistoryPanel isDark={isDark} caseOnly={histCaseOnly} onCaseOnly={setHistCaseOnly} data={histData} setData={setHistData} />
            </div>
          )}

          {/* Prompts drawer (narrow) — same slot as history and examples */}
          {narrow && isPromptsOpen && (
            <div className="absolute top-0 bottom-0 right-0 z-40" style={{ width: "300px", maxWidth: "85%", backgroundColor: isDark ? dk.surface : "white" }}>
              <PromptsPanel
                isDark={isDark}
              prompts={prompts}
              onUse={openUse}
              onFav={toggleFav}
              onEdit={(pr) => setPromptEdit({ initial: pr, mode: pr.source === "mine" ? "edit" : "fork" })}
              onShare={(pr) => setPromptShare(pr)}
              onDelete={(pr) => setPromptDelete(pr)}
              onNew={() => setPromptEdit({ initial: null, mode: "new" })}
              onOpenLibrary={() => setLibraryOpen(true)}
              />
            </div>
          )}

          {/* Favourite questions drawer (narrow, /v1) — same slot as history */}
          {narrow && isFavQOpen && (
            <div className="absolute top-0 bottom-0 right-0 z-40" style={{ width: "260px", maxWidth: "85%", backgroundColor: isDark ? dk.surface : "white" }}>
              <FavQuestionsPanel isDark={isDark} onUse={(q) => insertPrompt(q)} />
            </div>
          )}

          {/* Examples drawer (narrow) — overlays from the right, same slot as history */}
          {narrow && isExamplesOpen && (
            <div className="absolute top-0 bottom-0 right-0 z-40" style={{ width: "300px", maxWidth: "85%", backgroundColor: isDark ? dk.surface : "white" }}>
              <ExamplesPanel
                isDark={isDark}
                examples={examples}
                onAdd={() => setEditing({ ex: null })}
                onUse={(ex) => { setInUse(ex); setToast(`הדוגמה "${ex.name}" בשימוש`); }}
                onEdit={(ex) => setEditing({ ex })}
                onDelete={(ex) => setPendingDelete(ex)}
              />
              <button onClick={() => setIsExamplesOpen(false)} className="absolute z-50 size-6 flex items-center justify-center rounded-full bg-white shadow" style={{ top: "8px", left: "8px", border: `1px solid ${c.border}` }} title="סגור">
                <X size={14} style={{ color: c.iconGray }} />
              </button>
            </div>
          )}

          {/* ── Page footer — legal disclaimer, pinned once for the chat column (not repeated per chat state) ── */}
          <div
            className="absolute bottom-0 left-0 right-0 flex justify-center px-6 z-40"
            hidden={chatFloat}
            style={{ height: FOOTER_HEIGHT, backgroundColor: isDark ? dk.bg : "white" }}
          >
            <div className="w-full max-w-[768px] flex flex-col items-center justify-end" style={{ paddingBottom: "20px" }}>
              <p
                className="text-[14px] text-center text-pretty"
                style={{ color: isDark ? dk.textMuted : c.textLight, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif", direction: "rtl", lineHeight: 1.3 }}
              >
                {/* the shield hangs outside the sentence, so it doesn't push a word to a second line */}
                <span className="relative">
                  <ShieldAlert size={14} className="absolute top-[2px]" style={{ insetInlineStart: "-20px" }} />
                </span>
                תוכנה זו מבוססת AI, ועלולה שלא לדייק ואף להטעות; היא אינה תחליף לשיקול דעת שיפוטי ומחייבת בחינה עצמאית.
              </p>
              <p
                className="text-[14px] text-center text-pretty"
                style={{ color: isDark ? dk.textMuted : c.textLight, fontFamily: "Noto Sans Hebrew, Noto Sans, sans-serif", direction: "rtl", lineHeight: 1.3 }}
              >
                הכלי משמש כאמצעי עזר בלבד לביצוע משימות טכניות. על המשתמש חובה להפעיל שיקול דעת בעת עיון או שימוש בתוכן המופק. הכלי אינו מתחייב לכסות את מלוא הפרטים, העובדות והטענות.
              </p>
            </div>
          </div>
        </div>
        </div>

        {/* ── RIGHT: History panel — column that PUSHES the chat (push mode only) ── */}
        {!narrow && isHistoryOpen && (
          <div className="flex-shrink-0 transition-all duration-300" style={{ width: `${HISTORY_WIDTH}px`, boxShadow: "0px 1px 2px rgba(0,0,0,0.3),0px 1px 3px 1px rgba(0,0,0,0.15)" }}>
            <HistoryPanel isDark={isDark} caseOnly={histCaseOnly} onCaseOnly={setHistCaseOnly} data={histData} setData={setHistData} />
          </div>
        )}

        {/* ── RIGHT: Favourite questions (/v1) — same slot as history (push mode only) ── */}
        {!narrow && isFavQOpen && (
          <div className="flex-shrink-0 transition-all duration-300" style={{ width: "260px", boxShadow: "0px 1px 2px rgba(0,0,0,0.3),0px 1px 3px 1px rgba(0,0,0,0.15)" }}>
            <FavQuestionsPanel isDark={isDark} onUse={(q) => insertPrompt(q)} />
          </div>
        )}

        {/* ── RIGHT: Examples panel — same slot as history (push mode only) ── */}
        {!narrow && isExamplesOpen && (
          <div className="flex-shrink-0 transition-all duration-300" style={{ width: "300px", boxShadow: "0px 1px 2px rgba(0,0,0,0.3),0px 1px 3px 1px rgba(0,0,0,0.15)" }}>
            <ExamplesPanel
              isDark={isDark}
              examples={examples}
              onAdd={() => setEditing({ ex: null })}
              onUse={(ex) => { setInUse(ex); setToast(`הדוגמה "${ex.name}" בשימוש`); }}
              onEdit={(ex) => setEditing({ ex })}
              onDelete={(ex) => setPendingDelete(ex)}
            />
          </div>
        )}

        {/* ── Prompt editor beside the table — where the documents screen opens the PDF ── */}
        {paneOpen && (
          <div
            className={chatFloat ? "relative flex-1 min-w-0" : "relative flex-shrink-0"}
            style={{ ...(chatFloat ? {} : { width: `${promptPaneW}px` }), borderInlineStart: `1px solid ${isDark ? dk.border : "#e6ebf3"}` }}
          >
            {promptPaneEl}
            {/* Drag the left edge to resize — the documents viewer's grip. Narrow it enough and the
                floating chat docks back beside it. */}
            <div onMouseDown={startPaneResize} className="absolute top-0 bottom-0 left-0 z-20 group" style={{ width: "8px", cursor: "ew-resize" }} title="גרירה לשינוי רוחב העורך">
              <div className="absolute top-0 bottom-0 left-0 transition-colors group-hover:bg-[#cdd3df]" style={{ width: "2px" }} />
              <div
                className="absolute top-1/2 left-0 -translate-y-1/2 -translate-x-1/2 flex items-center justify-center rounded-md border transition-colors group-hover:!bg-[#0073ea] group-hover:!border-[#0073ea] group-hover:!text-white"
                style={{ width: "15px", height: "30px", backgroundColor: isDark ? "#2a3350" : "#eef2f8", borderColor: isDark ? dk.border : "#cfd8e6", color: isDark ? dk.textMuted : "#8a97ad" }}
              >
                <GripVertical size={13} strokeWidth={2} />
              </div>
            </div>
          </div>
        )}

        {/* ── RIGHT: Prompts table — the documents screen's table, beside the rail (push mode only).
            Expanded, it covers everything up to the rail and shows every column. ── */}
        {!narrow && isPromptsOpen && (
          <div
            // above the editor (and the chat floating over it), so the table's own grip is never covered
            className={promptsFocus ? "absolute top-0 bottom-0 z-[46]" : "relative flex-shrink-0 z-[41]"}
            style={promptsFocus
              ? { left: 0, right: "55px", backgroundColor: isDark ? dk.surface : "white" }
              : { width: `${promptsW}px`, borderInlineStart: `2px solid ${promptsResizing ? c.primary : isDark ? dk.border : "#dbe7f7"}` }}
          >
            <PromptTablePanel
              isDark={isDark}
              lite={lite}
              prompts={lite ? prompts.filter((x) => !x.parts && !/\[[^\]]+\]/.test(x.body)) : prompts} // the reduced version has no fields to fill (Hanna, 2026-11-24)
              width={promptsFocus ? vw - BAR_W : promptsW}
              isFocus={promptsFocus}
              onToggleFocus={() => setPromptsFocus((v) => !v)}
              onClose={togglePrompts}
              openId={promptPane?.initial?.id ?? null}
              lastId={promptPane ? null : lastPromptId}
              onOpen={openPromptPane}
              onNew={() => { if (lite) { setPromptEdit({ initial: null, mode: "new" }); return; } setPromptsFocus(false); setChatMin(true); setChatPos(null); setPromptPane({ initial: null, mode: "new" }); }}
              onUse={openUse}
              onFav={toggleFav}
              onPin={togglePin}
              onEdit={openPromptPane}
              onShare={(pr) => setPromptShare(pr)}
              onDelete={(pr) => setPromptDelete(pr)}
              onMinWidth={setPromptsMin}
              admin={adminActions}
            />
            {/* Resize handle on the left edge, the documents table's grip chip */}
            {!promptsFocus && (
              <div onMouseDown={startPromptsResize} className="absolute top-0 bottom-0 z-10 group" style={{ left: "-2px", width: "8px", cursor: "ew-resize" }} title="גרירה לשינוי רוחב">
                <div
                  className="absolute top-1/2 left-0 -translate-y-1/2 -translate-x-1/2 flex items-center justify-center rounded-md border transition-colors group-hover:!bg-[#0073ea] group-hover:!border-[#0073ea] group-hover:!text-white"
                  style={{ width: "15px", height: "30px", backgroundColor: promptsResizing ? c.primary : (isDark ? "#2a3350" : "#eef2f8"), borderColor: promptsResizing ? c.primary : (isDark ? dk.border : "#cfd8e6"), color: promptsResizing ? "white" : (isDark ? dk.textMuted : "#8a97ad") }}
                >
                  <GripVertical size={13} strokeWidth={2} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Right icon bar ── */}
        <div className="flex-shrink-0 flex flex-col items-center pt-5 pb-4 border-l" style={{ width: BAR_W, borderColor: isDark ? dk.border : "#ebf3ff", backgroundColor: sidebarBg }}>
          <div className="mb-4"><SideTip label="שיחה חדשה" isDark={isDark}>
          <button
            onClick={() => { setConvKey((k) => k + 1); setIsPanelOpen(false); setIsHistoryOpen(false); setIsPromptsOpen(false); setHistCaseOnly(HAS_SCOPED_HISTORY); }}
            className="size-8 flex items-center justify-center rounded hover:opacity-90 transition-opacity"
            style={{ backgroundColor: c.primary, color: "white" }}
            aria-label="שיחה חדשה"
          >
            <Plus size={16} />
          </button>
          </SideTip></div>
          <div className="flex flex-col items-center gap-2">
            {topIcons.map(({ Icon, label }) => {
              const isHist = label === "היסטוריה";
              const isEx = label === "דוגמאות";
              const isPr = label === "פרומפטים";
              const isFq = label === "שאלות מועדפות";
              const active = (isHist && isHistoryOpen) || (isEx && isExamplesOpen) || (isPr && isPromptsOpen) || (isFq && isFavQOpen);
              // Active is carried by the icon's colour alone: a filled square reads as a primary
              // action, which is what the + button above actually is — not what a toggle is.
              return (
                <SideTip key={label} label={label} isDark={isDark}>
                <button
                  onClick={isHist ? toggleHistory : isEx ? toggleExamples : isPr ? togglePrompts : isFq ? toggleFavQ : undefined}
                  className="size-8 flex items-center justify-center rounded transition-colors hover:bg-black/5"
                  style={{ color: active ? c.primary : iconCol }}
                  aria-label={label}
                >
                  <Icon size={19} />
                </button>
                </SideTip>
              );
            })}
          </div>
          <div className="flex-1" />
          <div className="w-9 border-t mb-3" style={{ borderColor: isDark ? dk.border : c.border }} />
          <SidebarBottom isDark={isDark} iconCol={iconCol} />
        </div>

      </div>

      {/* ── Examples: editor, delete confirmation, save toast ── */}
      {editing && (
        <ExampleModal
          key={editing.ex?.id ?? "new"}
          isDark={isDark}
          initial={editing.ex}
          onSave={saveExample}
          onClose={() => setEditing(null)}
        />
      )}
      {pendingDelete && (
        <ConfirmDelete
          isDark={isDark}
          kind="דוגמה"
          name={pendingDelete.name}
          onConfirm={() => {
            setExamples((prev) => prev.filter((p) => p.id !== pendingDelete.id));
            setInUse((u) => (u?.id === pendingDelete.id ? null : u));
            setPendingDelete(null);
          }}
          onClose={() => setPendingDelete(null)}
        />
      )}
      {/* ── Prompts: library, editor, share, field-fill, removal ── */}
      {libraryOpen && (
        <PromptLibrary
          isDark={isDark}
          prompts={prompts}
          onClose={() => setLibraryOpen(false)}
          onUse={openUse}
          onFav={toggleFav}
          onEdit={(pr) => setPromptEdit({ initial: pr, mode: pr.source === "mine" ? "edit" : "fork" })}
          onShare={(pr) => setPromptShare(pr)}
          onDelete={(pr) => setPromptDelete(pr)}
          onRate={ratePrompt}
        />
      )}
      {promptEdit?.initial?.removed && !promptEdit.copy && (
        <PromptRemoved pr={promptEdit.initial as Prompt} isDark={isDark} onUnfav={() => unfavRemoved(promptEdit.initial!.id!)}
          onFork={() => setPromptEdit({ initial: promptEdit.initial, mode: "fork", copy: true })} onClose={() => setPromptEdit(null)} />
      )}
      {promptEdit && !(promptEdit.initial?.removed && !promptEdit.copy) && (
        <PromptEditor
          key={`${promptEdit.initial?.id ?? promptEdit.mode}${promptEdit.copy ? "-copy" : ""}`}
          isDark={isDark}
          lite={lite}
          initial={promptEdit.initial}
          mode={promptEdit.mode}
          onSave={savePrompt}
          onClose={() => setPromptEdit(null)}
        />
      )}
      {promptShare && (
        <PromptShare
          isDark={isDark}
          lite={lite}
          initial={promptShare}
          onShare={doShare}
          onClose={() => setPromptShare(null)}
        />
      )}
      {draftReplace && (
        <PromptConfirm
          isDark={isDark}
          title="להחליף את הטיוטה?"
          note={`יש לך טיוטה של שאלה מפורטת בשדה הצ׳אט. הפרומפט ׳${draftReplace.name}׳ יחליף אותה והטיוטה תימחק.`}
          confirmLabel="החלפה"
          safe
          warn
          onConfirm={() => { loadDetailed(draftReplace); setDraftReplace(null); }}
          onClose={() => setDraftReplace(null)}
        />
      )}
      {promptDelete && (
        <PromptConfirm
          isDark={isDark}
          title={promptDelete.source === "shared" ? "הסרת הפרומפט מהמאגר המשותף" : "מחיקת הפרומפט"}
          note={promptDelete.source === "shared"
            ? "הפרומפט יפסיק להופיע לשאר המשתמשים. מי שכבר שמר אותו אצלו — העותק שלו נשאר, כי הוא כבר שלו."
            : "הפרומפט יימחק מהמאגר שלך. אם שיתפת אותו, העותק המשותף נשאר במאגר."}
          confirmLabel={promptDelete.source === "shared" ? "הסרה משיתוף" : "מחיקה"}
          onConfirm={() => {
            setPrompts((prev) => prev.filter((x) => x.id !== promptDelete.id));
            setPromptPane((p) => (p?.initial?.id === promptDelete.id ? null : p));
            setToast(promptDelete.source === "shared" ? "הפרומפט הוסר מהמאגר" : "הפרומפט נמחק");
            setPromptDelete(null);
          }}
          onClose={() => setPromptDelete(null)}
        />
      )}
      {adminSystem && (
        <PromptConfirm
          isDark={isDark}
          title="להגדיר כפרומפט מערכת?"
          note={`הפרומפט ׳${adminSystem.name}׳ יוגדר כפרומפט מערכת לכלל המשתמשים, ושם המחבר יוסר ממנו.`}
          confirmLabel="אישור"
          safe
          onConfirm={() => { makeSystem(adminSystem); setAdminSystem(null); }}
          onClose={() => setAdminSystem(null)}
        />
      )}
      {adminDelete && (
        <PromptConfirm
          isDark={isDark}
          title="למחוק את הפרומפט מהמאגר?"
          note={`הפרומפט ׳${adminDelete.name}׳ יימחק מהמאגר לכל המשתמשים. אי אפשר לבטל את הפעולה.`}
          confirmLabel="מחיקה"
          plain
          onConfirm={() => {
            // kept, greyed, only for whoever saved or pinned it, with the reason if one was given (Hanna, 2026-12-30)
            const reason = removeReason.trim() || undefined;
            setPrompts((prev) => prev.flatMap((x) => (x.id !== adminDelete.id ? [x] : x.fav || x.pinned ? [{ ...x, removed: true, removedReason: reason }] : [])));
            setPromptPane((p) => (p?.initial?.id === adminDelete.id ? null : p));
            setToast("הפרומפט נמחק מהמאגר");
            setAdminDelete(null); setRemoveReason("");
          }}
          onClose={() => { setAdminDelete(null); setRemoveReason(""); }}
        >
          {/* apart from the warning: what those who kept it will see (Hanna, 2026-12-30) */}
          <div className="text-[15px] mt-4 leading-relaxed" style={{ color: isDark ? dk.text : c.text }}>מי ששמר אותו במועדפים יראה שהוא הוסר, ואפשר להציג לו גם את הסיבה:</div>
          <div className="text-[13px] mt-3 mb-1" style={{ color: isDark ? dk.text : c.text }}>סיבת ההסרה <span style={{ color: isDark ? dk.textMuted : c.textLight }}>(לא חובה)</span></div>
          <textarea
            value={removeReason} onChange={(e) => setRemoveReason(e.target.value)} rows={2}
            placeholder="למשל: הפרומפט מבוסס על נוסח חוק שתוקן"
            className="w-full outline-none text-[14px] leading-relaxed rounded-[4px] px-3 py-2 resize-y"
            style={{ border: `1px solid ${isDark ? dk.border : c.inputBorder}`, backgroundColor: isDark ? dk.input : "white", color: isDark ? dk.text : c.text }}
          />
        </PromptConfirm>
      )}
      {toast && (
        <div
          className="fixed left-1/2 z-[80] flex items-center gap-2 px-4 py-2.5 rounded-md shadow-lg text-[13px]"
          style={{ bottom: "32px", transform: "translateX(-50%)", backgroundColor: "#2b3247", color: "white", fontFamily: "Noto Sans Hebrew, sans-serif", direction: "rtl" }}
        >
          <Check size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
