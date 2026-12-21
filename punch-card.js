// כרטיסיית ניקוב דיגיטלית — הפרח בגני
// מודול להטמעה במערכת הקיימת (GitHub Pages + Firebase Firestore).
//
// שדות שנוספים למסמך החבר ב-Firestore:
//   punchCount    : מספר הניקובים בכרטיסייה הנוכחית (0–10)
//   punchHistory  : מערך { at: ISO string, by: string } — היסטוריית ניקובים
//   giftReady     : true כשהכרטיסייה מלאה וממתינה למימוש מתנה
//   giftsRedeemed : כמה מתנות מומשו עד היום
//   lastPunchAt   : ISO string של הניקוב האחרון
//
// שימוש:
//   import { addPunch, redeemGift, renderPunchCard } from './punch-card.js';
//   await addPunch(db, memberId, 'שם המוכר');
//   renderPunchCard(document.getElementById('card'), member.punchCount || 0);

import {
  doc, runTransaction, arrayUnion,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// ===== הגדרות — להתאים למערכת =====
export const PUNCH_CONFIG = {
  collection: 'clubMembers', // שם אוסף חברי המועדון ב-Firestore
  totalPunches: 10,          // כמה ניקובים עד מתנה
  giftText: 'מתנה מהחנות',   // מה מקבלים בניקוב ה-10
};

/**
 * הוספת ניקוב לחבר. מחזיר { punchCount, giftReady }.
 * אם הכרטיסייה כבר מלאה (giftReady) — לא מוסיף, מחזיר את המצב הקיים.
 */
export async function addPunch(db, memberId, by = '') {
  const ref = doc(db, PUNCH_CONFIG.collection, memberId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('החבר לא נמצא');
    const data = snap.data();
    const current = data.punchCount || 0;
    if (data.giftReady) return { punchCount: current, giftReady: true, alreadyFull: true };

    const next = Math.min(current + 1, PUNCH_CONFIG.totalPunches);
    const giftReady = next >= PUNCH_CONFIG.totalPunches;
    const now = new Date().toISOString();
    tx.update(ref, {
      punchCount: next,
      giftReady,
      lastPunchAt: now,
      punchHistory: arrayUnion({ at: now, by }),
    });
    return { punchCount: next, giftReady, alreadyFull: false };
  });
}

/**
 * מימוש המתנה: מאפס את הכרטיסייה ומעלה את מונה המתנות.
 * לקרוא רק אחרי שהמתנה ניתנה בפועל ללקוח.
 */
export async function redeemGift(db, memberId, by = '') {
  const ref = doc(db, PUNCH_CONFIG.collection, memberId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('החבר לא נמצא');
    const data = snap.data();
    if (!data.giftReady) throw new Error('הכרטיסייה עדיין לא מלאה');
    const now = new Date().toISOString();
    tx.update(ref, {
      punchCount: 0,
      giftReady: false,
      giftsRedeemed: (data.giftsRedeemed || 0) + 1,
      punchHistory: arrayUnion({ at: now, by, type: 'gift-redeemed' }),
    });
    return { punchCount: 0, giftReady: false, giftsRedeemed: (data.giftsRedeemed || 0) + 1 };
  });
}

/** ביטול ניקוב אחרון (טעות של מוכר). */
export async function undoPunch(db, memberId) {
  const ref = doc(db, PUNCH_CONFIG.collection, memberId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('החבר לא נמצא');
    const data = snap.data();
    const current = data.punchCount || 0;
    if (current === 0) return { punchCount: 0, giftReady: false };
    const next = current - 1;
    tx.update(ref, { punchCount: next, giftReady: false });
    return { punchCount: next, giftReady: false };
  });
}

const FLOWER = (c) => `<svg viewBox="0 0 24 24" width="19" height="19"><path d="M12 21 C12 14 12 9 12 4 M12 12 C8 12 5 9 5 5 C9 5 12 8 12 12 M12 15 C16 15 19 12 19 8 C15 8 12 11 12 15" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const DIAMOND = (c) => `<svg viewBox="0 0 24 24" width="19" height="19"><g fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round"><rect x="4" y="10" width="16" height="10"/><path d="M3 7 h18 v3 H3 Z"/><path d="M12 7 v13"/><path d="M12 7 C9 7 7.5 5.8 7.5 4.2 C7.5 2.8 9 2 10.2 2.8 C11.4 3.6 12 7 12 7 C12 7 12.6 3.6 13.8 2.8 C15 2 16.5 2.8 16.5 4.2 C16.5 5.8 15 7 12 7 Z"/></g></svg>`;

/**
 * ציור הכרטיסייה — עיצוב נקי ואלגנטי, בלי אימוג'ים.
 * el — אלמנט DOM; punches — כמה ניקובים יש.
 */
export function renderPunchCard(el, punches = 0, opts = {}) {
  const total = PUNCH_CONFIG.totalPunches;
  const full = punches >= total;
  let circles = '';
  for (let i = 1; i <= total; i++) {
    const filled = i <= punches;
    const isGift = i === total;
    circles += `<span style="
      width:46px;height:46px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;
      margin:4px;border:1px solid ${filled ? '#d98aa5' : '#cfdcc9'};
      background:${filled ? '#fbeef2' : 'transparent'};
    ">${isGift ? DIAMOND(filled ? '#d98aa5' : '#a9bfa4') : (filled ? FLOWER('#4a6b4f') : `<span style="color:#a9bfa4;font-size:13px">${i}</span>`)}</span>`;
  }
  el.innerHTML = `
    <div dir="rtl" style="font-family:'Frank Ruhl Libre',Georgia,serif;text-align:center;padding:26px 22px;border:1px solid #dfe5dc;border-radius:4px;background:#f7f9f5;max-width:440px;margin:auto;color:#243528">
      <div style="letter-spacing:3px;font-size:11px;color:#7d9179;text-transform:uppercase">מועדון לקוחות</div>
      <div style="font-size:24px;margin-top:4px">הפרח בגני</div>
      <div style="width:44px;height:1px;background:#7d9179;margin:14px auto"></div>
      <div style="margin:6px 0 14px">${circles}</div>
      <div style="font-size:15px;color:#5c665e">
        ${full
          ? `הכרטיסייה מלאה — מגיעה לך ${PUNCH_CONFIG.giftText}`
          : `עוד ${total - punches} ניקובים ומקבלים ${PUNCH_CONFIG.giftText}`}
      </div>
    </div>`;
}
