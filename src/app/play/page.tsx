import { GameRunner } from "@/components/game/GameRunner";
import { Banner320 } from "@/components/Adsterra";

export default function PlayPage() {
  return (
    <>
      <GameRunner mode="daily" />
      <Banner320 className="mt-5" />
    </>
  );
}
