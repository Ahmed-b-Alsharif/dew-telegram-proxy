function safeText(value, max = 500) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

function escapeHtml(value) {
  return safeText(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function validMoney(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 10000000;
}

function amount(value, fallback = 0) {
  return validMoney(value) ? Number(value) : fallback;
}

function money(value) {
  return "EGP " + amount(value).toFixed(2);
}

function validSecret(received, expected) {
  if (typeof received !== "string" || typeof expected !== "string" || !expected || received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= received.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function formatOrderDate(value) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date) + " (Cairo time)";
}

function buildOrderMessages(order) {
  const c = order.customer || {};
  const items = order.lines.map((line) => {
    const qty = Number(line.qty);
    const name = escapeHtml(safeText(line.name || "Product", 120));
    const unit = validMoney(line.unit) ? Number(line.unit) : Number(line.total) / qty;
    const originalUnit = validMoney(line.originalUnit) ? Number(line.originalUnit) : unit;
    const unitText = originalUnit > unit
      ? money(unit) + " (was " + money(originalUnit) + ")"
      : money(unit);
    return "• <b>" + qty + " × " + name + "</b>\n  " + unitText + " each  ·  <b>" + money(line.total) + "</b>";
  });

  const itemsTotal = amount(order.itemsTotal);
  const originalItemsTotal = amount(order.originalItemsTotal, itemsTotal);
  const productSaleDiscount = amount(order.productSaleDiscount, Math.max(0, originalItemsTotal - itemsTotal));
  const orderDiscount = amount(order.discount);
  const shippingDiscount = amount(order.shippingDiscount);
  const deliveryCharged = amount(order.delivery);
  const deliveryBeforeDiscount = deliveryCharged + shippingDiscount;
  const totalSavings = productSaleDiscount + orderDiscount + shippingDiscount;
  const discountInfo = order.discountInfo && typeof order.discountInfo === "object" ? order.discountInfo : {};
  const method = String(discountInfo.method || (order.promoCode ? "code" : "")).toLowerCase();
  const offerTitle = safeText(discountInfo.title || "", 120);
  const promoCode = safeText(order.promoCode || "", 80);
  const offerLabel = method === "automatic" ? "Automatic offer" : (promoCode ? "Promo code" : "Order discount");

  const paymentMethod = String(order.paymentMethod || "cod").trim().toLowerCase();
  const paymentLabel = paymentMethod === "instapay" ? "InstaPay" : "Cash on delivery";
  const paymentStatus = safeText(order.paymentStatus || (paymentMethod === "instapay" ? "Awaiting InstaPay payment" : "Unpaid (COD)"), 80);
  const orderStatus = safeText(order.status || "Pending", 80);
  const area = escapeHtml(order.area || order.areaName || order.areaId || "Not specified");
  const address = escapeHtml(c.address || "Not provided");
  const customerNote = safeText(c.note || "", 500);
  const whatsapp = safeText(c.whatsapp || "", 40);
  const phone = safeText(c.phone || "Not provided", 40);
  const customerName = escapeHtml((safeText(c.first) + " " + safeText(c.last)).trim() || "Not provided");

  const summary = [
    "<b>🛍️ DEW — NEW ORDER</b>",
    "<b>" + escapeHtml(order.number) + "</b>  ·  " + escapeHtml(formatOrderDate(order.date)),
    "Status: " + escapeHtml(orderStatus),
    "Payment: " + escapeHtml(paymentLabel) + " — " + escapeHtml(paymentStatus),
    "",
    "<b>👤 CUSTOMER</b>",
    customerName,
    "Phone: <code>" + escapeHtml(phone) + "</code>",
    ...(whatsapp && whatsapp !== phone ? ["WhatsApp: <code>" + escapeHtml(whatsapp) + "</code>"] : []),
    "Area: " + area,
    "Address: " + address,
    ...(customerNote ? ["Note: " + escapeHtml(customerNote)] : []),
    "",
    "<b>🛒 ITEMS (" + order.lines.length + ")</b>",
    ...items,
    "",
    "<b>💰 PAYMENT SUMMARY</b>",
    ...(productSaleDiscount > 0 ? ["Products before sale: " + money(originalItemsTotal), "Product savings: −" + money(productSaleDiscount)] : []),
    "Products subtotal: " + money(itemsTotal),
    ...(orderDiscount > 0 ? [escapeHtml(offerLabel) + ": −" + money(orderDiscount)] : []),
    ...(offerTitle ? ["Offer: " + escapeHtml(offerTitle)] : []),
    ...(promoCode ? ["Code: <code>" + escapeHtml(promoCode) + "</code>"] : []),
    ...(shippingDiscount > 0
      ? ["Delivery: " + money(deliveryBeforeDiscount) + " → " + money(deliveryCharged) + " (saved " + money(shippingDiscount) + ")"]
      : ["Delivery: " + money(deliveryCharged)]),
    ...(totalSavings > 0 ? ["Total savings: −" + money(totalSavings)] : []),
    "<b>✅ TOTAL TO COLLECT: " + money(order.total) + "</b>"
  ].join("\n");

  // Keep the order summary intact; split only unusually long item lists into readable follow-up messages.
  const header = [
    "<b>🛍️ DEW — NEW ORDER</b>",
    "<b>" + escapeHtml(order.number) + "</b>  ·  " + escapeHtml(formatOrderDate(order.date)),
    "Status: " + escapeHtml(orderStatus),
    "Payment: " + escapeHtml(paymentLabel) + " — " + escapeHtml(paymentStatus),
    "",
    "<b>👤 CUSTOMER</b>",
    customerName,
    "Phone: <code>" + escapeHtml(phone) + "</code>",
    ...(whatsapp && whatsapp !== phone ? ["WhatsApp: <code>" + escapeHtml(whatsapp) + "</code>"] : []),
    "Area: " + area,
    "Address: " + address,
    ...(customerNote ? ["Note: " + escapeHtml(customerNote)] : []),
    ""
  ].join("\n");
  const footer = [
    "",
    "<b>💰 PAYMENT SUMMARY</b>",
    ...(productSaleDiscount > 0 ? ["Products before sale: " + money(originalItemsTotal), "Product savings: −" + money(productSaleDiscount)] : []),
    "Products subtotal: " + money(itemsTotal),
    ...(orderDiscount > 0 ? [escapeHtml(offerLabel) + ": −" + money(orderDiscount)] : []),
    ...(offerTitle ? ["Offer: " + escapeHtml(offerTitle)] : []),
    ...(promoCode ? ["Code: <code>" + escapeHtml(promoCode) + "</code>"] : []),
    ...(shippingDiscount > 0
      ? ["Delivery: " + money(deliveryBeforeDiscount) + " → " + money(deliveryCharged) + " (saved " + money(shippingDiscount) + ")"]
      : ["Delivery: " + money(deliveryCharged)]),
    ...(totalSavings > 0 ? ["Total savings: −" + money(totalSavings)] : []),
    "<b>✅ TOTAL TO COLLECT: " + money(order.total) + "</b>"
  ].join("\n");

  const messages = [];
  let current = header + "<b>🛒 ITEMS (" + order.lines.length + ")</b>\n";
  for (const item of items) {
    const addition = item + "\n\n";
    if (current.length + addition.length + footer.length > 3800 && current !== header + "<b>🛒 ITEMS (" + order.lines.length + ")</b>\n") {
      messages.push(current.trimEnd());
      current = "<b>ITEMS CONTINUED — " + escapeHtml(order.number) + "</b>\n";
    }
    current += addition;
  }
  current += footer;
  if (current.length <= 3900) {
    messages.push(current.trimEnd());
  } else {
    // Extremely long item lists: send the compact order/payment summary separately.
    messages.push(current.slice(0, 3900));
  }
  return messages;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");

  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const expectedSecret = process.env.TELEGRAM_PROXY_SECRET;
  const receivedSecret = req.headers["x-dew-proxy-secret"];
  if (!validSecret(receivedSecret, expectedSecret)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
  const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
  if (!BOT_TOKEN || !CHAT_ID) {
    return res.status(500).json({ error: "Telegram proxy is not configured" });
  }

  try {
    const rawBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
    if (Buffer.byteLength(rawBody, "utf8") > 12000) {
      return res.status(413).json({ error: "Request too large" });
    }

    const order = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    if (!order || typeof order !== "object" || Array.isArray(order)) {
      return res.status(400).json({ error: "Invalid order payload" });
    }
    if (!/^DEW#\d{1,12}$/.test(String(order.number || ""))) {
      return res.status(400).json({ error: "Invalid order number" });
    }
    if (!order.customer || typeof order.customer !== "object" || Array.isArray(order.customer)) {
      return res.status(400).json({ error: "Invalid customer details" });
    }
    if (!Array.isArray(order.lines) || order.lines.length < 1 || order.lines.length > 40) {
      return res.status(400).json({ error: "Invalid order items" });
    }
    if (![order.itemsTotal, order.delivery, order.total].every(validMoney)) {
      return res.status(400).json({ error: "Invalid order totals" });
    }

    for (const line of order.lines) {
      const qty = Number(line?.qty);
      if (!Number.isSafeInteger(qty) || qty < 1 || qty > 99 || !validMoney(line?.total)) {
        return res.status(400).json({ error: "Invalid order item" });
      }
      if (line.unit !== undefined && !validMoney(line.unit)) {
        return res.status(400).json({ error: "Invalid order item price" });
      }
      if (line.originalUnit !== undefined && !validMoney(line.originalUnit)) {
        return res.status(400).json({ error: "Invalid original item price" });
      }
    }

    const messages = buildOrderMessages(order);
    for (const message of messages) {
      const tgRes = await fetch("https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: CHAT_ID, text: message, parse_mode: "HTML" })
      });

      const data = await tgRes.json();
      if (!tgRes.ok || !data.ok) {
        console.error("Telegram sendMessage failed", tgRes.status);
        return res.status(502).json({ error: "Telegram could not send the notification" });
      }
    }

    return res.status(200).json({ success: true, messagesSent: messages.length });
  } catch (err) {
    console.error("Telegram proxy request failed", err);
    return res.status(400).json({ error: "Invalid request" });
  }
}
