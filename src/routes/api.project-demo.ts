import { createFileRoute } from "@tanstack/react-router";
import {
  type ExpertConfig,
  projectDemoError,
  proxyProjectDemo,
} from "@/features/project-demo/proxy.server";
import { createApiContext } from "@/lib/orpc/create-context";

export const Route = createFileRoute("/api/project-demo")({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        try {
          const { auth } = createApiContext(
            request.headers,
            context.env,
            context.executionCtx,
          );
          const session = await auth.api.getSession({
            headers: request.headers,
          });
          return proxyProjectDemo(
            request,
            context.env as Env & ExpertConfig,
            session?.user.role,
          );
        } catch {
          return projectDemoError("无法验证登录状态，请重新登录。", 401);
        }
      },
    },
  },
});
