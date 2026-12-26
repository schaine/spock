// The Insights dashboard was called Signals until 2026-12-26 (issue #191): a shared link to a Large view's old
// address, /signals/w6, leads for good to its new one, with its Region and period.
import { createFileRoute, redirect } from "@tanstack/react-router";
import { insightsChoicesFrom } from "@/lib/dashboard-choices";

export const Route = createFileRoute("/signals/$relationship")({
  validateSearch: insightsChoicesFrom,
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: "/insights/$relationship", params, search, statusCode: 308 });
  },
});
