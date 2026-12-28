import type { RegistrationState } from "./transition";

export type HeadcountItem = { state: RegistrationState; memberCount: number; picked: boolean };

const HOLDS_A_PLACE: readonly RegistrationState[] = [
  "PendingPayment", "PaymentSubmitted", "PaymentRejected", "Confirmed", "CheckedIn",
];

export function headcount(items: HeadcountItem[]): number {
  return items
    .filter((item) => HOLDS_A_PLACE.includes(item.state) || (item.state === "Registered" && item.picked))
    .reduce((total, item) => total + item.memberCount, 0);
}
