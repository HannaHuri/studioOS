"use client";

// "שאלות מועדפות" — the favourites tab as it is in the product today (Figma 13707-3504).
// Only in /v1, under דוגמאות (Hanna, 2026-12-13): at first there are two releases, one still with
// favourite questions and one with the prompt library. In the real release it replaces the library.

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { c, dk, FONT } from "./theme";

const START = [
  "הכן מסמך הכנה לדיון - שאלה ארוכה לדוגמה, שאלה ארוכה לדוגמה, הכן מסמך הכנה לדיון, הכן מסמך הכנה לדיון, הכן מסמך הכנה לדיון, הכן מסמך הכנה לדיון",
  "הכן טבלת בקשות, הכן טבלת בקשות, הכן טבלת בקשות",
  "הכן רשימת מחלוקות",
  "הכן רשימת הפניות משפטיות",
];

export function FavQuestionsPanel({ isDark, onUse }: { isDark: boolean; onUse: (text: string) => void }) {
  const [items, setItems] = useState(START);
  const subCol = isDark ? dk.textMuted : c.textLight;
  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: isDark ? dk.surface : "white", fontFamily: FONT, borderLeft: `1px solid ${isDark ? dk.border : "#dcdee8"}` }} dir="rtl">
      <div className="px-[16px] pt-4 pb-3">
        <span className="text-[16px] leading-[1.25]" style={{ color: subCol }}>שאלות מועדפות</span>
      </div>
      {/* the scrollbar on the right, light and without arrows, as in the rest of the product */}
      <div className="flex-1 min-h-0 overflow-y-auto docs-scroll" dir="ltr">
        <div dir="rtl" className="flex flex-col gap-3 px-4 pb-4">
          {items.length === 0 && (
            <p className="text-[14px] leading-5 pt-2" style={{ color: subCol }}>אין עדיין שאלות מועדפות. אפשר לשמור שאלה מתוך השיחה.</p>
          )}
          {items.map((q, i) => (
            <div
              key={q}
              role="button" tabIndex={0}
              onClick={() => onUse(q)}
              onKeyDown={(e) => { if (e.key === "Enter") onUse(q); }}
              title="לחיצה מכניסה את השאלה לצ'ט"
              className="group flex items-start gap-2 rounded-lg cursor-pointer transition-colors"
              style={{ padding: "12px 12px 12px 8px", backgroundColor: isDark ? dk.input : "#ebf3ff" }}
            >
              <span className="flex-1 min-w-0 text-[14px] leading-5 line-clamp-4" style={{ color: isDark ? dk.text : c.text }}>{q}</span>
              <button
                onClick={(e) => { e.stopPropagation(); setItems((prev) => prev.filter((_, j) => j !== i)); }}
                aria-label="מחיקה מהמועדפות" title="מחיקה מהמועדפות"
                className="size-6 flex-shrink-0 flex items-center justify-center rounded hover:bg-black/5 transition-colors self-center"
                style={{ color: c.iconGray }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
