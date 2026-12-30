// Immutable defaults also reconstruct historical v2 payments.
export function pricingConfig(env = process.env) {
  const read = (name, fallback, min, max) => {
    const raw = env[name] ?? String(fallback);
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isInteger(value) || value < min || value > max) {
      throw new Error("Invalid mat configuration: " + name);
    }
    return value;
  };
  return {
    base: read("MAT_BASE_PRICE_MXN", 1399, 1, 10101),
    single: read("MAT_SINGLE_DISCOUNT", 10, 0, 99),
    msi: read("MAT_MSI_DISCOUNT", 15, 0, 99),
    volume: read("MAT_VOLUME_DISCOUNT", 20, 0, 99),
    minimum: read("MAT_MIN_WHOLESALE_QTY", 5, 1, 99),
    days: read("MAT_DELIVERY_BUSINESS_DAYS", 45, 1, 365),
  };
}

// Snapshot only public values, never the environment or any credential.
export const revision = c => [c.base, c.single, c.msi, c.volume, c.minimum, c.days].join("-");
export function fromSnapshot(snapshot) {
  const [base, single, msi, volume, minimum, days] = String(snapshot).split("-");
  const config = pricingConfig({
    MAT_BASE_PRICE_MXN: base, MAT_SINGLE_DISCOUNT: single, MAT_MSI_DISCOUNT: msi,
    MAT_VOLUME_DISCOUNT: volume, MAT_MIN_WHOLESALE_QTY: minimum, MAT_DELIVERY_BUSINESS_DAYS: days,
  });
  if (revision(config) !== snapshot) throw new Error("Invalid pricing snapshot");
  return config;
}
