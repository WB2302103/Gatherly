const RATE_TTL_MS = 60 * 60 * 1000;
const rateCache = new Map();

export const checkoutCurrencies = ["BDT", "SGD", "MYR", "INR", "USD"];

export async function quoteCurrency(amount, baseCurrency, targetCurrency) {
  const base = baseCurrency.toUpperCase();
  const target = targetCurrency.toUpperCase();

  if (!checkoutCurrencies.includes(target)) {
    throw new Error("Unsupported checkout currency");
  }
  if (base === target) {
    return {
      amount: Number(Number(amount).toFixed(2)),
      exchangeRate: 1,
      baseCurrency: base,
      currency: target,
    };
  }

  let cached = rateCache.get(base);
  if (!cached || cached.expiresAt <= Date.now()) {
    const response = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Exchange-rate service is unavailable");
    const data = await response.json();
    if (data.result !== "success" || !data.rates || typeof data.rates !== "object") {
      throw new Error("Exchange-rate service returned an invalid response");
    }
    cached = { rates: data.rates, updatedAt: data.time_last_update_utc, expiresAt: Date.now() + RATE_TTL_MS };
    rateCache.set(base, cached);
  }

  const exchangeRate = Number(cached.rates[target]);
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    throw new Error(`Exchange rate for ${target} is unavailable`);
  }

  return {
    amount: Number((Number(amount) * exchangeRate).toFixed(2)),
    exchangeRate,
    baseCurrency: base,
    currency: target,
    rateUpdatedAt: cached.updatedAt,
  };
}
