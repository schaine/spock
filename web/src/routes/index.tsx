import { createFileRoute, redirect } from "@tanstack/react-router";

// The Signals dashboard becomes the home page when it is built (#60).
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/data" });
  },
});
