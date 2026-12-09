import { Badge, type BadgeTone } from "./Badge.tsx";

/** Props for StatusPill displaying booking, verification, or listing states. */
export interface StatusPillProps {
  /** Status value such as Pending, Accepted, Completed, Cancelled, active, flagged. */
  status: string;
  /** Optional custom Tailwind classes. */
  className?: string;
}

const STATUS_TONES: Record<string, BadgeTone> = {
  accepted: "green",
  completed: "green",
  approved: "green",
  active: "green",
  resolved: "green",
  verified: "green",
  confirmed: "green",
  ready: "green",
  pending: "amber",
  open: "amber",
  paused: "amber",
  investigating: "amber",
  cancelled: "red",
  rejected: "red",
  flagged: "red",
};

/** Renders a color-coded status indicator pill. */
export function StatusPill({ status, className = "" }: StatusPillProps) {
  const tone = STATUS_TONES[status.toLowerCase()] ?? "neutral";
  return (
    <Badge tone={tone} className={className}>
      {status}
    </Badge>
  );
}
