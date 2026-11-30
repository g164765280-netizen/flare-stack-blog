import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/lib/db";

const localWorkbench = "http://127.0.0.1:3086/";

export const Route = createFileRoute("/api/project-demo/open")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const { getAuth } = await import("@/lib/auth/auth.server");
        const auth = getAuth({ db: getDb(context.env), env: context.env });
        const session = await auth.api.getSession({ headers: request.headers });
        if (!session) return leaveFor("/login");
        if (session.user.role !== "admin") return leaveFor("/");

        const env = context.env as Env & { RS_AGENT_WORKBENCH_URL?: string };
        const configured = env.RS_AGENT_WORKBENCH_URL?.trim();
        if (!configured) return leaveFor(localWorkbench);

        const target = workbenchUrl(configured, request.url);
        if (target) return leaveFor(target.href);

        return new Response("工作台地址无效，请检查博客的部署配置。", {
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

function workbenchUrl(configured: string, requestUrl: string) {
  try {
    const target = new URL(configured);
    const origin = new URL(requestUrl);
    if (
      target.protocol !== "https:" ||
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
