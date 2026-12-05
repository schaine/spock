import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  // One query cache per router, so a server render never shares a Visitor's data with another.
  const queryClient = new QueryClient();
  return createRouter({ routeTree, context: { queryClient }, scrollRestoration: true });
}
