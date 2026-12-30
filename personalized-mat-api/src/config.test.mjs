import test from "node:test";
import assert from "node:assert/strict";
import { pricingConfig, revision } from "./config.mjs";
import { buildCheckoutParameters, createCheckout } from "./payments.mjs";
import { validatePaidSession } from "./webhook.mjs";
import { getCheckoutSession } from "./session.mjs";
import { validateQuote } from "./index.mjs";

const origin = "https://www.melocotonmove.com";
const env = {
  PERSONALIZED_MAT_SITE_ORIGIN: origin, PERSONALIZED_MAT_CHECKOUT_READY: "true",
  MAT_BASE_PRICE_MXN: "1699", MAT_SINGLE_DISCOUNT: "7", MAT_MSI_DISCOUNT: "12",
  MAT_VOLUME_DISCOUNT: "19", MAT_MIN_WHOLESALE_QTY: "8", MAT_DELIVERY_BUSINESS_DAYS: "36",
};
const c = pricingConfig(env);
const body = { quantity: 8, promotion: "msi15", revision: revision(c) };
const request = data => ({ body: JSON.stringify(data) });
const paid = params => ({
  id: "cs_test_abc", livemode: false, payment_status: "paid", mode: "payment", currency: "mxn",
  metadata: params.metadata, amount_total: Number(params.metadata.totalCents),
});

test("public pricing never exposes unrelated environment fields or starts a payment", async () => {
  const result = await createCheckout(request({ action: "pricing" }), { ...env, SECRET: "hidden" });
  assert.deepEqual(JSON.parse(result.body), { ok: true, pricing: c, revision: "1699-7-12-19-8-36" });
});
test("bad settings stop quotes", () => {
  for (const value of ["0", "-1", "", "1.5", "1399MXN", "10102"]) {
    assert.throws(() => pricingConfig({ MAT_BASE_PRICE_MXN: value }));
  }
  assert.throws(() => pricingConfig({ MAT_MSI_DISCOUNT: "100" }));
});
test("custom minimum and discounts agree with Stripe", () => {
  assert.equal(validateQuote({ quantity: 7, promotion: "single10" }, c).totalCents, 7*1699*93);
  assert.throws(() => validateQuote({ ...body, quantity: 7 }, c));
  assert.equal(validateQuote({ ...body, promotion: "volume20" }, c).totalCents, 8*1699*81);
  const params = buildCheckoutParameters(body, origin, c);
  assert.equal(params.line_items[0].price_data.unit_amount, 1699*88);
  assert.equal(params.metadata.deliveryBusinessDays, "36");
});
test("stale storefront cannot initiate checkout after increase", async () => {
  for (const rev of [undefined, revision(pricingConfig({}))]) {
    assert.equal((await createCheckout(request({ ...body, revision: rev }), env)).statusCode, 409);
  }
});
test("v3 receipt uses original terms independently of current settings", async () => {
  const session = paid(buildCheckoutParameters(body, origin, c));
  const stripe = { checkout: { sessions: { retrieve: async () => session } } };
  const result = await getCheckoutSession({ queryStringParameters: { session_id: session.id } },
    { MAT_BASE_PRICE_MXN: "1999" }, { stripe });
  const data = JSON.parse(result.body);
  assert.equal(data.amountTotal, 8*1699*88);
  assert.equal(data.discountPercent, 12);
  assert.equal(data.deliveryBusinessDays, 36);
  assert.throws(() => validatePaidSession({ ...session, amount_total: 1 }));
  delete session.metadata.pricingSnapshot;
  assert.throws(() => validatePaidSession(session));
});
test("v2 payments keep the original $1399 price", () => {
  const session = paid(buildCheckoutParameters({ quantity: 1, promotion: "single10" }, origin, pricingConfig({})));
  session.metadata.pricingVersion = "v2";
  delete session.metadata.pricingSnapshot;
  assert.equal(validatePaidSession(session).totalCents, 125910);
});
