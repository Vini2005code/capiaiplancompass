import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/consultora")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { consultantEndpoint } = await import("@/lib/consultant.server");
        return consultantEndpoint(request);
      },
    },
  },
});
