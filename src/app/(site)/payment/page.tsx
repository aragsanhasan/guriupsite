'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ShieldCheck, MessageCircle, Check, Copy, CheckCircle2, Phone } from 'lucide-react';
import WaafiCheckout from '@/components/WaafiCheckout';
import { plans } from '@/app/lib/waafi';
function PaymentForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Params
  const planId = searchParams.get('planId');
  const plan = planId === plans.agent.id ? 'agent' : planId === plans.hotel.id ? 'hotel' : null;
  const [checkout, setCheckout] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!plan) return <a className="block p-10 underline" href="/subscription">Choose a subscription plan</a>;
  const planName = plans[plan].name;
  const amount = (plans[plan].cents / 100).toFixed(2);
  const supportPhone = '+252 63 3227084';
  const cleanPhone = '252633227084';
  const generateWhatsAppUrl = () => 'https://wa.me/' + cleanPhone + '?text=' +
    encodeURIComponent('Please help me activate ' + planName + ' for USD ' + amount + ' for one month.');

  const handleCopyPhone = () => {
    navigator.clipboard.writeText(cleanPhone);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans text-slate-900 pb-24">
      
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => router.back()} 
              className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-black text-slate-900">Complete Subscription</h1>
              <p className="text-xs text-slate-400 font-medium">{planName} • ${amount}/mo</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full text-emerald-700 font-bold text-xs">
            <ShieldCheck size={16} /> Verified Checkout
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-8">
        <section className="rounded-3xl bg-slate-900 p-6 text-white">
          <h2 className="text-xl font-bold">Pay by mobile wallet or bank account</h2>
          <button onClick={() => setCheckout(true)} className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-bold">
            Pay USD {amount} with WaafiPay
          </button>
          {checkout && <WaafiCheckout plan={plan} onClose={() => setCheckout(false)} />}
        </section>
        <h2 className="text-lg font-bold">Manual payment via WhatsApp</h2>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-in fade-in duration-300">
            
            {/* Left: Step-by-Step Payment Instructions (8 Cols) */}
            <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
              <div>
                <h3 className="text-xl font-black text-slate-900">How to Complete Your Payment</h3>
                <p className="text-xs text-slate-500 mt-0.5">Quick manual verification with our 24/7 billing operators</p>
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0065eb] font-black text-sm flex items-center justify-center shrink-0 mt-0.5">1</div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900">Confirm Your Plan Details</h4>
                    <p className="text-xs text-slate-500 mt-1">You are upgrading to <strong>{planName}</strong> for <strong>${amount} USD / month</strong>.</p>
                  </div>
                </div>

                <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0065eb] font-black text-sm flex items-center justify-center shrink-0 mt-0.5">2</div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900">Send Merchant Payment</h4>
                    <p className="text-xs text-slate-500 mt-1">We accept ZAAD, eDahab, EVC Plus, Telebirr, M-Pesa, or direct bank transfer.</p>
                  </div>
                </div>

                <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0065eb] font-black text-sm flex items-center justify-center shrink-0 mt-0.5">3</div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900">Send Slip for Instant Activation</h4>
                    <p className="text-xs text-slate-500 mt-1">Click the button below to message our priority verification line. Your dashboard badges and listings will be unlocked in under 2 minutes.</p>
                  </div>
                </div>
              </div>

              {/* Direct WhatsApp Callout */}
              <div className="p-6 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-md">Official Line</span>
                  <p className="text-xl font-black text-emerald-950 mt-1.5">{supportPhone}</p>
                  <p className="text-xs text-emerald-700 font-medium">Available 24/7 on WhatsApp & Direct Call</p>
                </div>

                <div className="flex gap-2 w-full sm:w-auto">
                  <a
                    href={generateWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 transition-all"
                  >
                    <MessageCircle size={16} /> Open WhatsApp Chat
                  </a>
                  <button
                    onClick={handleCopyPhone}
                    className="px-3.5 py-3 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Plan Summary (4 Cols) */}
            <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-6">
              <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                <span className="text-xs font-black uppercase tracking-wider text-slate-400">Selected Plan</span>
                <span className="text-xs font-bold px-2 py-0.5 bg-blue-50 text-blue-600 rounded-md">Pro Tier</span>
              </div>

              <div>
                <h4 className="text-2xl font-black text-slate-900">{planName}</h4>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-3xl font-black text-slate-900">${amount}</span>
                  <span className="text-xs text-slate-500 font-bold">/ month</span>
                </div>
              </div>

              <div className="space-y-2 py-4 border-y border-slate-100 text-xs font-bold text-slate-600">
                <div className="flex items-center gap-2"><CheckCircle2 size={14} className="text-emerald-500" /> Verified Badge Included</div>
                <div className="flex items-center gap-2"><CheckCircle2 size={14} className="text-emerald-500" /> Top-Ranked Public Placement</div>
                <div className="flex items-center gap-2"><CheckCircle2 size={14} className="text-emerald-500" /> Instant Customer Contact Routing</div>
                <div className="flex items-center gap-2"><CheckCircle2 size={14} className="text-emerald-500" /> 0% Transaction Fees</div>
              </div>

              <a
                href={generateWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-4 bg-[#0065eb] hover:bg-[#0052c1] text-white rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 transition-all hover:scale-[1.02]"
              >
                <MessageCircle size={18} /> Chat with Billing Operator
              </a>

              <a
                href={`tel:${cleanPhone}`}
                className="w-full py-3 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border border-slate-200 transition-colors"
              >
                <Phone size={14} /> Call Support Directly
              </a>
            </div>

          </div>
      </main>
    </div>
  );
}

export default function PaymentPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="w-8 h-8 border-3 border-[#0065eb] border-t-transparent rounded-full animate-spin"></div>
      </div>
    }>
      <PaymentForm />
    </Suspense>
  );
}
