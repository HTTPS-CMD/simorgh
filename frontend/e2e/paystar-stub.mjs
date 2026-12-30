/**
 * Stands in for PayStar while testing on one machine: node e2e/paystar-stub.mjs
 * Start the backend with PAYSTAR_STUB_URL=http://127.0.0.1:8199. Only the development settings read it, and only a local address is accepted.
 * It follows the published contract (create, payment, verify, inquiry and the signatures). No real payment is ever involved.
 */
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = 8199, GATEWAY = "stub-gateway-0001", KEY = "stub-sign-key-0001", CARD = "603799******0590";
const deals = new Map(), sign = (...parts) => createHmac("sha512", KEY).update(parts.join("#")).digest("hex");
const read = (request) => new Promise((done) => { let text = ""; request.on("data", (c) => (text += c)); request.on("end", () => done(text)); });
const safe = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${PORT}`);
  const json = (body, code = 200) => { response.writeHead(code, { "Content-Type": "application/json" }); response.end(JSON.stringify(body)); };
  if (url.pathname === "/payment" || url.pathname === "/leave") {
    const deal = [...deals.values()].find((d) => d.token === url.searchParams.get("token"));
    if (!deal) { response.writeHead(404); return response.end("unknown token"); }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    if (url.pathname === "/payment") {
      const choice = (label, pay) => `<form action="/leave"><input type="hidden" name="token" value="${safe(deal.token)}"><input type="hidden" name="pay" value="${pay}"><button>${label}</button></form>`;
      return response.end(`<!doctype html><html lang="fa" dir="rtl"><title>درگاه آزمایشی</title><h1>درگاه آزمایشی</h1><p>${deal.amount} ریال</p>${choice("پرداخت", 1)}${choice("انصراف", 0)}`);
    }
    // The browser carries the answer back with a form, like the real gateway.
    const paid = url.searchParams.get("pay") === "1", fields = { status: paid ? "1" : "-98", order_id: deal.order_id, ref_num: deal.ref, transaction_id: "T1", ...(paid ? { card_number: CARD, hashed_card_number: "x", tracking_code: deal.tracking } : {}) };
    deal.state = paid ? "VERIFY_PENDING" : "CANCELED";
    return response.end(`<!doctype html><form method="post" action="${safe(deal.callback)}">${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${safe(v)}">`).join("")}</form><script>document.forms[0].submit()</script>`);
  }
  const body = JSON.parse((await read(request)) || "{}");
  if (request.headers.authorization !== `Bearer ${GATEWAY}`) return json({ status: "unauthenticated", message: "unauthenticated" }, 401);
  if (url.pathname === "/create") {
    if (body.sign !== sign(body.amount, body.order_id, body.callback)) return json({ status: -7, message: "badData", data: [] });
    const deal = { ...body, ref: randomUUID().replaceAll("-", "").slice(0, 16), token: randomUUID(), tracking: String(Date.now()).slice(-9), state: "INIT" };
    deals.set(deal.ref, deal);
    return json({ status: 1, message: "Ok", data: { token: deal.token, ref_num: deal.ref, order_id: deal.order_id, payment_amount: deal.amount } });
  }
  const deal = deals.get(body.ref_num);
  if (!deal) return json({ status: -5, message: "invalidRefNumber", data: [] });
  if (url.pathname === "/verify") {
    if (body.sign !== sign(body.amount, deal.ref, CARD, deal.tracking) || body.amount !== deal.amount) return json({ status: -7, message: "badData", data: [] });
    if (deal.state === "SUCCEED") return json({ status: -6, message: "alreadyVerified", data: [] });
    deal.state = "SUCCEED";
    return json({ status: 1, message: "Ok", data: { price: deal.amount, ref_num: deal.ref, card_number: CARD, tracking_code: deal.tracking } });
  }
  if (url.pathname === "/inquiry") return json({ status: 1, message: "Ok", data: { ref_num: deal.ref, order_id: deal.order_id, status: deal.state, payment_amount: deal.amount, tracking_code: deal.state === "SUCCEED" ? deal.tracking : null, card_number: deal.state === "SUCCEED" ? CARD : null } });
  return json({ status: -1, message: "invalidRequest" }, 404);
}).listen(PORT, "127.0.0.1", () => console.log(`PayStar stub on ${PORT}`));
