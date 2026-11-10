"use client";
import Link from "next/link";
import { RedeemVoucher } from "@/components/RedeemVoucher";
import { useAccount } from "@/lib/account";
import { T } from "@/components/T";

/** Redeem a voucher (from the menu): a RABONA voucher code unlocks Unlimited for free until its end date. */
export default function RedeemPage() {
  const account = useAccount();
  const signedIn = !!account.data?.signedIn;
  return (
    <div className="mx-auto max-w-md space-y-4">
      {account.loading && !account.data ? <div className="card h-40 animate-pulse" /> : (
        <RedeemVoucher signedIn={signedIn} back="/redeem" onRedeemed={() => account.reload()} />
      )}
      <p className="text-center text-sm text-muted">
        <Link href="/unlimited" className="underline hover:text-chalk"><T>{"See what Unlimited includes"}</T></Link>
      </p>
    </div>
  );
}
