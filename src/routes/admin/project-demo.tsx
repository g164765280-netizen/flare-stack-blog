import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/lib/db";

export const Route = createFileRoute("/admin/project-demo")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const { getAuth } = await import("@/lib/auth/auth.server");
        const auth = getAuth({ db: getDb(context.env), env: context.env });
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session) return leaveFor("/login");
        if (session.user.role !== "admin") return leaveFor("/");

        const env = context.env as Env & { RS_AGENT_WORKBENCH_URL?: string };
        const target = workbenchUrl(env.RS_AGENT_WORKBENCH_URL, request.url);
        if (target) return leaveFor(target.href);

        return new Response("RS-Agent 工作台地址尚未配置。", {
          status: 503,
          headers: {
            "Cache-Control": "private, no-store",
            "Content-Type": "text/plain; charset=utf-8",
          },
        });
      },
    },
  },
});

function workbenchUrl(configured: string | undefined, requestUrl: string) {
  if (!configured) return null;

  try {
    const target = new URL(configured);
    const origin = new URL(requestUrl);
    const local = ["localhost", "127.0.0.1"];
    const localDevelopment =
      target.protocol === "http:" &&
      local.includes(origin.hostname) &&
      local.includes(target.hostname);
    if (
      (target.protocol !== "https:" && !localDevelopment) ||
      target.username ||
      target.password ||
      target.origin === origin.origin
    ) {
      return null;
    }
    return target;
  } catch {
    return null;
  }
}

function leaveFor(location: string) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
