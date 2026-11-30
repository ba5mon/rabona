import { LegalPage, Section } from "@/components/LegalPage";
import { LEGAL, contactLine } from "@/lib/legal";
import { CookieList } from "@/components/CookieList";

export const metadata = { title: "Privacy Policy · RABONA" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" effective={LEGAL.effective}>
      <p>
        RABONA is a daily football trivia game operated by {LEGAL.name} (&quot;we&quot;, &quot;us&quot;), based in the United States.
        This policy explains what we collect when you play, why, and the choices you have.
      </p>

      <Section title="What we collect">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><b className="text-chalk">Game data:</b> your answers, scores, streaks and the dates you played.</li>
          <li><b className="text-chalk">Profile:</b> the username, kit avatar and friend list you choose. Each player gets a random friend code.</li>
          <li><b className="text-chalk">Guest identifier:</b> if you play without signing in, a random ID stored in a cookie so we can remember your progress.</li>
          <li><b className="text-chalk">Google sign-in:</b> if you sign in with Google, we receive your Google account ID, name, email address and profile picture.</li>
          <li><b className="text-chalk">Subscriptions:</b> payments for RABONA Unlimited are handled by Paddle.com, our reseller and Merchant of Record, which processes your payment details under its own privacy policy. We never see or store your card number. We keep your Paddle customer and subscription IDs, subscription status and renewal date.</li>
          <li><b className="text-chalk">Technical data:</b> our hosting provider records standard server logs such as IP addresses and request times, for security and troubleshooting.</li>
        </ul>
      </Section>

      <Section title="How we use it">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>To run the game: serve the daily questions, check answers, calculate rarity scores, keep streaks and stats.</li>
          <li>To show leaderboards. Your username, avatar, scores and streak are visible to other players.</li>
          <li>To let friends find you. Once you've chosen a username, other players can search for it and send you a friend request; search shows your username, avatar and a short player tag, never your friend code.</li>
          <li>To provide RABONA Unlimited and manage your subscription.</li>
          <li>To keep the game fair and secure, for example to prevent cheating and abuse.</li>
        </ul>
        <p>Your answers count, anonymously, toward the answer statistics other players see (how common or rare an answer was).</p>
        <p>We never sell your answers, email address or account details. Players without RABONA Unlimited see ads from Google (see &quot;Advertising&quot; below).</p>
      </Section>

      <Section title="Cookies and local storage">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><code>rb_pid</code>: remembers your player profile (guest or signed in).</li>
          <li>Sign-in session cookies: keep you signed in.</li>
          <li>Your sound on/off preference, stored in your browser.</li>
          <li>Paddle sets its own cookies on the checkout to process payments and prevent fraud.</li>
          <li>Your privacy choice: Clickio, our consent provider, saves it in a cookie and in your browser&apos;s storage (<code>__lxG__consent__v2</code>) so the banner doesn&apos;t ask again.</li>
          <li>Google AdSense cookies, for players without RABONA Unlimited only: used by Google and its partners to show and measure ads (see &quot;Advertising&quot; below).</li>
          <li>Adsterra cookies, for players without RABONA Unlimited only: used by Adsterra and its advertisers to show ads, limit repeats and measure them.</li>
        </ul>
        <p>All but the last are needed for the game to work.</p>
        <p>The full list of cookies used on RABONA, kept up to date by our consent provider, Clickio:</p>
        <CookieList />
      </Section>

      <Section title="Advertising">
        <p>
          If you don&apos;t have RABONA Unlimited (a subscription, the Founder&apos;s Pass or a voucher), we show ads from Google AdSense and Adsterra (banners and ad cards at the bottom of our pages and, on pages outside the games, an ad that may open in a new tab when you click; never during or on top of a game).
          Google and its partners use cookies and similar technologies to show ads, limit how often you see the same one and measure them.
          Where you allow it, these ads can be personalised based on your visits to RABONA and other websites.
          Players with Unlimited see no ads, and the ad code isn&apos;t loaded for them.
        </p>
        <p>
          We ask for your consent before ad cookies are used, with a consent banner run by Clickio, and you can change your choice at any time
          with the privacy settings icon on the page. Anywhere, you can turn off
          personalised ads in <a className="underline" href="https://myadcenter.google.com/" target="_blank" rel="noreferrer">Google&apos;s My Ad Center</a>.
          How Google uses this information is explained at{" "}
          <a className="underline" href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">policies.google.com/technologies/partner-sites</a>.
        </p>
      </Section>

      <Section title="Daily reminders">
        <p>If you turn on reminders, your browser gives us a notification address (run by your browser or phone maker, e.g. Google or Apple) plus your time zone and chosen time. We use them only to send one reminder a day, on days you haven&apos;t played yet. Turn reminders off in your profile, or block notifications in your settings, and we stop and delete that address.</p>
      </Section>

      <Section title="Instagram comments">
        <p>When you comment an answer on one of our Instagram quiz posts, our system reads the comment through Instagram&apos;s official API to check the answer and reply. We count which answers were given (to work out how rare they are), keep a short log of the latest comments and replies for moderation, and don&apos;t link them to a RABONA account.</p>
      </Section>

      <Section title="Who we share it with">
        <p>We only share data with the service providers that run RABONA: Google (sign-in, and ads for players without Unlimited), Adsterra (ads for players without Unlimited), Paddle (payments and tax), Sentry (crash reports: what broke and on which page, without your IP address or cookies), Clickio (the consent banner, and page statistics: which pages are viewed, their titles, screen size and how fast pages load, used to measure and improve the site), Cloudflare Web Analytics (anonymous visitor counts such as pages viewed, country and the site you came from, without cookies) and our hosting and database providers. Each processes it to provide its service. We may also disclose information if the law requires it.</p>
      </Section>

      <Section title="How long we keep it">
        <p>We keep your data while your profile or account exists. You can delete your account yourself at any time in your profile (Player → Delete account): your profile, name, stats, friends and sign-in link are deleted straight away, and your past answers stay only as anonymous answers that can't be linked back to you. You can also email us and we'll do it within 30 days. Paddle and we may keep payment records for as long as tax and accounting laws require.</p>
      </Section>

      <Section title="Your choices and rights">
        <p>
          You can change your username and avatar on your profile and cancel your subscription at any time.
          To access, correct or delete your data, email {contactLine()}. Depending on where you live (for example California),
          you may have additional rights. We&apos;ll honour them and won&apos;t treat you differently for using them.
        </p>
      </Section>

      <Section title="Children">
        <p>RABONA isn&apos;t directed at children under 13, and we don&apos;t knowingly collect their personal information. If you believe a child has given us data, contact us and we&apos;ll delete it.</p>
      </Section>

      <Section title="Changes and contact">
        <p>We&apos;ll post any changes here and update the effective date. Questions: {contactLine()}.</p>
      </Section>
    </LegalPage>
  );
}
