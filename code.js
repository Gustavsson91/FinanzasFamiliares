const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

/**
 * Corre todos los días a las 09:00 AM (hora Argentina).
 * Revisa finanzas/gus_sole y envía push FCM por cada ítem NO pagado
 * que venza en 2 días o menos (o ya esté vencido).
 */
exports.notificarVencimientos = onSchedule(
  {
    schedule: "0 9 * * *",
    timeZone: "America/Argentina/Mendoza"
  },
  async () => {
    const docRef = db.doc("finanzas/gus_sole");
    const snap = await docRef.get();
    if (!snap.exists) return;

    const data = snap.data() || {};
    const tokens = Array.isArray(data.fcmTokens) ? data.fcmTokens.filter(Boolean) : [];
    if (tokens.length === 0) return;

    // Fecha de hoy en Mendoza (UTC-3)
    const now = new Date();
    const argNow = new Date(now.toLocaleString("en-US", { timeZone: "America/Argentina/Mendoza" }));
    const today = new Date(argNow.getFullYear(), argNow.getMonth(), argNow.getDate());
    const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;

    const alerts = [];

    // 1. Gastos propios del mes actual
    const ownItems = Array.isArray(data.ownItems) ? data.ownItems : [];
    const monthlyOwn = data.monthlyRecords?.[monthKey]?.own || {};

    for (const item of ownItems) {
      const rec = monthlyOwn[item.id] || {};
      const isPaid = rec.status === "Pagado" || !!rec.paid;
      if (isPaid) continue;

      const dueDate = rec.dueDate || item.dueDate || "";
      if (!dueDate) continue;

      const [y, m, d] = dueDate.split("-").map(Number);
      if (!y || !m || !d) continue;

      const diffDays = Math.round((new Date(y, m - 1, d) - today) / 86400000);
      if (diffDays <= 2) {
        const when = diffDays < 0 ? `Vencido (${Math.abs(diffDays)}d)` : diffDays === 0 ? "Vence HOY" : `Vence en ${diffDays}d`;
        alerts.push(`${item.name}: ${when}`);
      }
    }

    // 2. Gastos EBBE
    const ebbeItems = Array.isArray(data.ebbeItems) ? data.ebbeItems : [];
    for (const item of ebbeItems) {
      if (item.status === "Pagado" || !item.dueDate) continue;

      const [y, m, d] = item.dueDate.split("-").map(Number);
      if (!y || !m || !d) continue;

      const diffDays = Math.round((new Date(y, m - 1, d) - today) / 86400000);
      if (diffDays <= 2) {
        const when = diffDays < 0 ? `Vencido (${Math.abs(diffDays)}d)` : diffDays === 0 ? "Vence HOY" : `Vence en ${diffDays}d`;
        alerts.push(`[EBBE] ${item.name}: ${when}`);
      }
    }

    if (alerts.length === 0) return;

    const body = alerts.slice(0, 4).join(" | ") + (alerts.length > 4 ? ` (+${alerts.length - 4} más)` : "");

    const response = await admin.messaging().sendEachForMulticast({
      tokens,
      notification: {
        title: "Finanzas Gus & Sole — Vencimientos",
        body
      }
    });

    // Limpia tokens inválidos/expirados automáticamente
    const validTokens = [];
    response.responses.forEach((res, idx) => {
      if (res.success || res.error?.code !== "messaging/registration-token-not-registered") {
        validTokens.push(tokens[idx]);
      }
    });

    if (validTokens.length !== tokens.length) {
      await docRef.update({ fcmTokens: validTokens });
    }
  }
);
