// The payment backend checks these monthly USD amounts against its own plan prices.
export const plans = {
  agent: { id: 'agent_premium', name: 'Real Estate Pro', cents: 1000, role: 'reagent' },
  hotel: { id: 'hotel_premium', name: 'Hotel Business', cents: 2000, role: 'hoadmin' },
} as const;

export type Plan = keyof typeof plans;
export type Result = { status: string; referenceId?: string };

export function paymentRequest(plan: Plan, method: 'wallet' | 'bank', number: string) {
  const digits = number.trim().replace(/[ ()-]/g, '').replace(/^\+/, '');
  if (!/^25[23][1-9]\d{6,9}$/.test(digits)) return null;
  return {
    planId: plans[plan].id, cents: plans[plan].cents, method,
    ...(method === 'bank' ? { bankPhone: digits } : { phone: digits }),
  };
}

export async function submitPayment(
  request: NonNullable<ReturnType<typeof paymentRequest>>,
  call: (input: typeof request) => Promise<{ data: Result }>,
): Promise<Result> {
  try {
    const { data } = await call(request);
    if (['paid', 'active', 'declined', 'invalid'].includes(data?.status)) return data;
    return { status: 'review', referenceId: data?.referenceId };
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'functions/unauthenticated') return { status: 'auth' };
    if (code === 'functions/failed-precondition' || code === 'functions/not-found') {
      return { status: 'unavailable' };
    }
    return { status: 'review' };
  }
}
