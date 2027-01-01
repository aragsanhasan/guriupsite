'use client';

import { useEffect, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth } from '@/app/lib/firebase';
import { paymentRequest, plans, submitPayment, type Plan, type Result } from '@/app/lib/waafi';

const messages: Record<string, string> = {
  pending: 'Approve the WaafiPay request on your phone. Keep this window open.',
  paid: 'Payment confirmed. Your subscription is active.',
  active: 'You already have an active subscription. No payment was requested.',
  review: 'Payment unconfirmed. Do not pay again. Check your wallet or bank and contact support.',
  declined: 'Payment declined. Check your account details before trying again.',
  invalid: 'This plan or payment information was not accepted. Check your details.',
  auth: 'Sign in again to continue.',
  unavailable: 'Checkout is unavailable. No payment was requested.',
  account: 'This plan does not match your signed-in account. Choose the plan for your account type.',
  checking: 'Checking your account...',
};

export default function WaafiCheckout({ plan, phone = '', onClose }: {
  plan: Plan; phone?: string; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const [number, setNumber] = useState(phone);
  const [method, setMethod] = useState<'wallet' | 'bank'>('wallet');
  const [result, setResult] = useState<Result>({ status: 'entry' });
  const { status } = result;
  const pending = status === 'pending' || status === 'checking';
  const confirmed = status === 'paid' || status === 'active';
  const product = plans[plan];
  const request = paymentRequest(plan, method, number);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function close() {
    if (busy.current) return;
    if (confirmed) window.location.assign('/dashboard/' + plan);
    else onClose();
  }

  async function pay() {
    if (!request || busy.current) return;
    busy.current = true;
    setResult({ status: 'checking' });
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) return setResult({ status: 'auth' });
      const res = await fetch('/api/users/me', {
        headers: { Authorization: 'Bearer ' + await user.getIdToken() },
        cache: 'no-store', signal: AbortSignal.timeout(15000),
      });
      if (res.status === 401) return setResult({ status: 'auth' });
      if (!res.ok) return setResult({ status: 'unavailable' });
      const { user: account } = await res.json();
      if (account?.role !== product.role) return setResult({ status: 'account' });
      if (auth.currentUser !== user) return setResult({ status: 'auth' });
      const call = httpsCallable<typeof request, Result>(
        getFunctions(app, 'us-central1'), 'createWaafiPayment', { timeout: 125000 },
      );
      setResult({ status: 'pending' });
      setResult(await submitPayment(request, call));
    } catch {
      setResult({ status: 'unavailable' });
    } finally {
      busy.current = false;
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="waafi-title" onCancel={e => { e.preventDefault(); close(); }}
      className="m-auto w-[min(92vw,420px)] rounded-3xl bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/60">
      <h2 id="waafi-title" className="text-xl font-black">Pay with WaafiPay</h2>
      <p className="mt-2 mb-5 text-sm">{product.name} / 1 month / USD ${(product.cents / 100).toFixed(2)}</p>
      {['entry', 'declined', 'invalid'].includes(status) && (
        <form onSubmit={e => { e.preventDefault(); void pay(); }} className="space-y-4">
          <fieldset className="flex gap-2">
            <legend className="sr-only">Payment method</legend>
            {(['wallet', 'bank'] as const).map(value => (
              <button key={value} type="button" aria-pressed={method === value} onClick={() => setMethod(value)}
                className="flex-1 rounded-xl border p-3 text-sm font-bold aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-700">
                {value === 'wallet' ? 'Mobile wallet' : 'Bank account'}
              </button>
            ))}
          </fieldset>
          <label className="block text-sm font-semibold">
            {method === 'bank' ? 'Bank-linked phone' : 'Wallet phone'} (+252 or +253)
            <input type="tel" required autoComplete="tel" value={number} onChange={e => setNumber(e.target.value)}
              className="mt-2 w-full rounded-xl border p-3" placeholder="+252 63 1234567" />
          </label>
          {number && !request && <p className="text-sm text-red-700">Enter the full phone number with country code.</p>}
          <button disabled={!request || pending} className="w-full rounded-xl bg-blue-600 p-3 font-bold text-white disabled:opacity-50">
            Pay USD ${(product.cents / 100).toFixed(2)}
          </button>
        </form>
      )}
      <div role="status" className="mt-4 text-sm">
        {messages[status]}
        {result.referenceId && <p className="mt-2 break-all">Reference {result.referenceId}</p>}
      </div>
      {status === 'auth' && <a href="/login" className="block pt-4 text-blue-700">Sign in</a>}
      {!pending && <button onClick={close} className="mt-4 w-full rounded-xl bg-slate-100 p-3 font-bold">
        {confirmed ? 'Open dashboard' : 'Close'}
      </button>}
    </dialog>
  );
}
