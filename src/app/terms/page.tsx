import Link from "next/link";
import { LegalPage, Section } from "@/components/LegalPage";
import { LEGAL, contactLine } from "@/lib/legal";
import { FOUNDER, PLANS } from "@/lib/shared";

export const metadata = { title: "Terms of Service · RABONA" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" effective={LEGAL.effective}>
      <p>
        These terms apply to your use of RABONA, operated by {LEGAL.name}. By playing, creating an account or subscribing,
        you agree to them. If you don&apos;t agree, please don&apos;t use RABONA.
      </p>

      <Section title="Who can play">
        <p>You must be at least 13 to use RABONA. If you&apos;re under the age of majority where you live, you need a parent or guardian&apos;s permission to subscribe.</p>
      </Section>

      <Section title="The game">
        <p>
          RABONA is an independent fan game about association football. It isn&apos;t affiliated with or endorsed by FIFA, UEFA,
          any league, club or player. Names of competitions, clubs and players belong to their respective owners.
        </p>
        <p>
          Rarity scores depend on how other players answer, so they can change during the day and settle at the daily reset
          (00:00 UTC). Answer checking and scoring are decided by our systems. We may correct questions, answers or scores
          when we find mistakes.
        </p>
      </Section>

      <Section title="Your account and fair play">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Keep your sign-in secure. You&apos;re responsible for activity on your account.</li>
          <li>Don&apos;t cheat: no bots, scripts, multiple accounts to manipulate scores or rarity, or exploiting bugs.</li>
          <li>Choose a username that isn&apos;t offensive, impersonating, or infringing on others&apos; rights.</li>
        </ul>
        <p>We may change usernames, remove scores, or suspend accounts that break these rules.</p>
      </Section>

      <Section title="RABONA Unlimited">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>RABONA Unlimited costs {PLANS.monthly.price} USD per month, or {PLANS.yearly.price} USD per year (the same access, {PLANS.yearly.save} less than twelve monthly payments), plus any sales tax or VAT that applies where you live. You may be shown the price in your local currency, and your bank may charge conversion fees.</li>
          <li>Each account can hold one Unlimited subscription at a time.</li>
          <li><b className="text-chalk">Founder&apos;s Pass:</b> for the first {FOUNDER.limit} buyers only, Unlimited is also sold as a one-time payment of {FOUNDER.price} USD
            (plus any tax) with no renewals. It gives Unlimited on that account for as long as RABONA is operated. If RABONA ever closes, the pass
            ends with it. Passes are counted when paid; if two people pay for the last one at the same moment, both keep theirs. A Founder&apos;s
            Pass doesn&apos;t cancel an existing subscription: cancel it yourself in Manage billing.</li>
          <li><b className="text-chalk">Our order process is conducted by our online reseller Paddle.com.</b> Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns, and its <a href="https://www.paddle.com/legal/checkout-buyer-terms" className="underline" target="_blank" rel="noreferrer">buyer terms</a> also apply to your purchase.</li>
          <li><b className="text-chalk">It renews automatically at the end of each billing period</b> (every month or every year, depending on your plan) until you cancel. You authorise Paddle to charge your payment method each period.</li>
          <li>You can cancel at any time from your <Link href="/profile" className="underline">profile</Link> (Manage billing). You keep access until the end of the period you&apos;ve paid for.</li>
          <li>You can get a full refund of any payment within 14 days of that payment. See the <Link href="/refunds" className="underline">Refund Policy</Link> for how.</li>
          <li>If a renewal payment fails, Unlimited is paused until the payment method is updated.</li>
          <li>We may change the price with at least 30 days&apos; notice. The new price applies from your next renewal, and you can cancel before then.</li>
          <li>Unlimited is unranked practice: it doesn&apos;t affect leaderboards, streaks or daily stats.</li>
        </ul>
      </Section>

      <Section title="Availability and changes">
        <p>We work to keep RABONA running but can&apos;t promise it will always be available or error-free. We may change, suspend or discontinue features. If we discontinue Unlimited, we&apos;ll stop future charges.</p>
      </Section>

      <Section title="Disclaimers and liability">
        <p>
          RABONA is provided &quot;as is&quot;, without warranties of any kind, to the extent the law allows. To the extent the law allows,
          we aren&apos;t liable for indirect or consequential losses, and our total liability for any claim is limited to the amount you
          paid us in the 12 months before the claim.
        </p>
      </Section>

      <Section title="Governing law, changes and contact">
        <p>
          These terms are governed by the laws of {LEGAL.state ? `the State of ${LEGAL.state}` : "the state where the operator is registered"}, United States.
          We&apos;ll post changes here and update the effective date. If changes are significant, we&apos;ll tell subscribers in advance.
          Questions: {contactLine()}.
        </p>
      </Section>
    </LegalPage>
  );
}
