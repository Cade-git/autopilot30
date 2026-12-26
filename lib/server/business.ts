/** Who runs the shop. The legal pages stay hidden until the name and email are set. */
export interface Business {
  name: string;
  email: string;
  /** Days a buyer has to ask for a refund; null when no promise is made. */
  refundDays: number | null;
}

export function business(): Business | null {
  const name = process.env.BUSINESS_NAME?.trim();
  const email = process.env.SUPPORT_EMAIL?.trim();
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const days = Number(process.env.REFUND_DAYS);
  return { name, email, refundDays: Number.isInteger(days) && days > 0 ? days : null };
}
