import { ObservationStatus } from '../generated/prisma/client';

export function isCapOverdue(
  cap: { targetDate: Date } | null,
  status: ObservationStatus,
  now: Date = new Date(),
): boolean {
  return (
    cap !== null &&
    status !== ObservationStatus.VERIFIED_CLOSED &&
    cap.targetDate.getTime() < now.getTime()
  );
}

export function canSubmitCap(status: ObservationStatus): boolean {
  return (
    status === ObservationStatus.OPEN || status === ObservationStatus.REOPENED
  );
}

export function canVerifyCap(status: ObservationStatus): boolean {
  return status === ObservationStatus.CAP_SUBMITTED;
}
