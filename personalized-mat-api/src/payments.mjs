import { pricingConfig, revision } from "./config.mjs";
import { validateQuote } from "./index.mjs";
import { getStripeSecret } from "./stripe-secret.mjs";

const json = (statusCode, data) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(data),
});

export function checkoutConfiguration(env = process.env) {
  const required = ["PERSONALIZED_MAT_SITE_ORIGIN"];
  if (env.PERSONALIZED_MAT_CHECKOUT_READY !== "true" || required.some((key) => !env[key])) return null;
  let origin;
  try { origin = new URL(env.PERSONALIZED_MAT_SITE_ORIGIN); } catch { return null; }
  if (origin.protocol !== "https:" && !(origin.protocol === "http:" && origin.hostname === "localhost")) return null;
  if (origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) return null;
  // Production checkout must return only to the official storefront.
  if (origin.origin !== "https://www.melocotonmove.com") return null;
  return { origin: origin.origin };
}

export function buildCheckoutParameters(body, origin, pricing = pricingConfig()) {
  const quote = validateQuote(body, pricing);
  const unitAmount = quote.discountedUnitCents;
  // Stripe's line item total must equal the server quote, including odd quantities.
  const itemQuantity = quote.quantity;
  if (itemQuantity * unitAmount !== quote.totalCents) {
    throw new Error("El total calculado no coincide.");
  }
  return {
    mode: "payment",
    // Stripe selects eligible payment methods from Dashboard settings.
    payment_method_options: { card: { installments: { enabled: quote.installmentsAllowed } } },
    line_items: [
      {
        price_data: {
          currency: "mxn",
          unit_amount: unitAmount,
          product_data: {
            name: "Mat profesional personalizado — Melocotón Move",
            description: `${quote.discountPercent}% de descuento ${quote.installmentsAllowed ? "con opción de 3 MSI" : "de contado"}. Envío gratis incluido. Entrega estimada en ${quote.deliveryBusinessDays} días hábiles.`,
          },
        },
        quantity: itemQuantity,
      },

    ],
    customer_creation: "always",
    billing_address_collection: "required",
    shipping_address_collection: { allowed_countries: ["MX"] },
    phone_number_collection: { enabled: true },
    success_url: origin + "/success?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: origin + "/crea-tu-mat?cancelled=1",
    metadata: {
      source: "melocoton_personalized_mat",
      promotion: quote.promotion,
      quantity: String(quote.quantity),
      freeUnits: String(quote.freeUnits),
      priceCents: String(quote.unitPriceCents),
      pricingVersion: "v3",
      pricingSnapshot: revision(pricing),
      discountPercent: String(quote.discountPercent),
      totalCents: String(quote.totalCents),
      deliveryBusinessDays: String(quote.deliveryBusinessDays),
      shippingPolicy: "free",
      designStatus: "pending_contact",
    },
    payment_intent_data: {
      metadata: { source: "melocoton_personalized_mat", promotion: quote.promotion, quantity: String(quote.quantity) },
    },
  };
}

export async function createCheckout(event, env = process.env) {
  const config = checkoutConfiguration(env);
  let params;
  try {
    if (typeof event.body !== "string" || event.body.length > 8192 || event.isBase64Encoded) throw new TypeError();
    const body = JSON.parse(event.body);
    const pricing = pricingConfig(env);
    if (body?.action === "pricing" && Object.keys(body).length === 1) {
      return json(200, { ok: true, pricing, revision: revision(pricing) });
    }
    if (!config) return json(503, { ok: false, code: "CHECKOUT_NOT_READY", message: "El pago personalizado todavía no está disponible." });
    // Old storefronts only understand the original prices.
    if (body?.revision === undefined && revision(pricing) !== revision(pricingConfig({}))) {
      throw new Error("STALE_PRICING");
    }
    params = buildCheckoutParameters(body, config.origin, pricing);
  } catch (err) {
    if (err.message === "STALE_PRICING") return json(409, { ok: false, message: "Los precios cambiaron. Revisa el nuevo total antes de continuar." });
    if (err instanceof TypeError || err instanceof RangeError || err instanceof SyntaxError) return json(400, { ok: false, message: "Cantidad o promoción inválida." });
    return json(503, { ok: false, message: "No se pudo validar el importe." });
  }
  try {
    const { default: Stripe } = await import("stripe");
    const secret = await getStripeSecret(env);
    if (!secret.startsWith("sk_live_")) return json(503, { ok: false, code: "LIVE_MODE_REQUIRED", message: "Checkout de producción no configurado." });
    const stripe = new Stripe(secret);
    const session = await stripe.checkout.sessions.create(params);
    if (!session.url) throw new Error("Stripe no devolvió URL.");
    return json(200, { ok: true, url: session.url });
  } catch (err) {
    console.error("Error al crear checkout personalizado", err);
    return json(503, { ok: false, message: "El pago está temporalmente no disponible." });
  }
}

