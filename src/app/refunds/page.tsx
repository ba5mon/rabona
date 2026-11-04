import Link from "next/link";
import { LegalPage, Section } from "@/components/LegalPage";
import { LEGAL, contactLine } from "@/lib/legal";
import { FOUNDER, PLANS } from "@/lib/shared";

export const metadata = { title: "Refund Policy · RABONA" };

export default function RefundsPage() {
  return (
    <LegalPage title="Refund Policy" effective={LEGAL.effective}>
      <p>
        The daily RABONA challenge is free. This policy covers RABONA Unlimited, the {PLANS.monthly.price} USD per month
        or {PLANS.yearly.price} USD per year subscription, and the one-time {FOUNDER.price} USD Founder&apos;s Pass. Our order process is conducted by our online reseller Paddle.com, the Merchant of Record for all our
        orders, so refunds are paid out by Paddle.
      </p>

      <Section title="14-day money-back guarantee">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><b className="text-chalk">You can get a full refund of any RABONA Unlimited payment within 14 days of that payment.</b> This applies to your first payment and to each renewal, monthly or yearly, and to the Founder&apos;s Pass.</li>
          <li>When a Founder&apos;s Pass is refunded, its lifetime Unlimited ends.</li>
          <li>You don&apos;t need to give a reason.</li>
          <li>The refund goes back to the payment method you used, in the currency you paid. Most banks show it within 5 to 10 business days.</li>
          <li>When a payment is refunded, Unlimited access for that billing period ends and the subscription is cancelled, so you won&apos;t be charged again.</li>
        </ul>
      </Section>

      <Section title="How to ask for a refund">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Find the receipt email from Paddle for the payment and use its link to request a refund, or go to <a href="https://paddle.net" className="underline" target="_blank" rel="noreferrer">paddle.net</a> and look up your order with the email address you paid with.</li>
          <li>Or contact us at {contactLine()} with the email address you paid with, and we&apos;ll arrange it with Paddle.</li>
        </ul>
      </Section>

      <Section title="After 14 days">
        <p>
          Payments older than 14 days aren&apos;t refundable, except where the law where you live gives you more rights. If
          something went wrong, for example you were charged twice or couldn&apos;t use Unlimited, contact us anyway and
          we&apos;ll look into it.
        </p>
      </Section>

      <Section title="Cancelling">
        <p>
          You can cancel any time from your <Link href="/profile" className="underline">profile</Link> (Manage billing). Cancelling
          stops future renewals, and you keep Unlimited until the end of the period you&apos;ve already paid for. Cancelling on
          its own doesn&apos;t refund the current period; ask for a refund as above if it&apos;s within 14 days.
        </p>
      </Section>

      <Section title="Paddle's terms">
        <p>
          Paddle&apos;s <a href="https://www.paddle.com/legal/checkout-buyer-terms" className="underline" target="_blank" rel="noreferrer">buyer terms</a> and{" "}
          <a href="https://www.paddle.com/legal/refund-policy" className="underline" target="_blank" rel="noreferrer">refund policy</a> also
          apply to your purchase. If anything here is less generous than those, their terms apply.
        </p>
      </Section>
    </LegalPage>
  );
}
