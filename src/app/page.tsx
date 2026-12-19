import { MatchBoard } from "@/components/match-board"
import { PurchaseGate } from "@/components/purchase-gate"

export default function Home() {
  return (
    <PurchaseGate>
      <MatchBoard />
    </PurchaseGate>
  )
}
