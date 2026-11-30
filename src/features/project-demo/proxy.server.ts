import { z } from "zod";

export const projectDemoRequest = z.object({
  question: z.string().trim().min(2).max(1000),
  scope: z.enum(["all", "paper", "code"]),
  action: z.enum(["search", "ask"]),
});

const expertReply = z.object({
  mode: z.enum(["evidence", "generated", "no_evidence"]),
  answer: z.string().max(16000),
  notice: z.string().max(300).optional(),
  model: z.string().max(200).optional(),
  retrieval_ms: z.number().nonnegative(),
  generation_ms: z.number().nonnegative().optional(),
  sources: z
    .array(
      z.object({
        id: z.number(),
        kind: z.enum(["paper", "code"]),
        title: z.string().max(350),
        location: z.string().max(250),
        snippet: z.string().max(500),
        url: z.url().refine((value) => {
          const url = new URL(value);
          return (
            url.protocol === "https:" &&
            !url.username &&
            !url.password &&
            ["arxiv.org", "github.com"].includes(url.hostname)
          );
        }),
      }),
    )
    .max(6),
});

export type ExpertConfig = {
  RS_EXPERT_URL?: string;
  RS_EXPERT_TOKEN?: string;
};

export function projectDemoError(error: string, status: number) {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function proxyProjectDemo(
  request: Request,
  env: ExpertConfig,
  role: string | null | undefined,
) {
  if (typeof role !== "string") return projectDemoError("请先登录。", 401);
  if (role !== "admin") return projectDemoError("此演示仅对管理员开放。", 403);
  const requestUrl = new URL(request.url);
  if (request.headers.get("Origin") !== requestUrl.origin)
    return projectDemoError("请求来源无效。", 403);
  if (
    !request.headers
      .get("Content-Type")
      ?.toLowerCase()
      .startsWith("application/json")
  ) {
    return projectDemoError("请提交 JSON 请求。", 415);
  }

  const endpoint = env.RS_EXPERT_URL;
  const token = env.RS_EXPERT_TOKEN;
  if (!endpoint || !token || token.length < 32) {
    return projectDemoError("专家服务尚未连接。", 503);
  }
  let origin: URL;
  try {
    origin = new URL(endpoint);
    const loopback =
      ["localhost", "127.0.0.1"].includes(requestUrl.hostname) &&
      ["localhost", "127.0.0.1"].includes(origin.hostname);
    if (
      !(
        origin.protocol === "https:" ||
        (loopback && origin.protocol === "http:")
      ) ||
      origin.username ||
      origin.password ||
      origin.search ||
      origin.hash
    ) {
      return projectDemoError("专家服务地址无效。", 503);
    }
  } catch {
    return projectDemoError("专家服务地址无效。", 503);
  }

  let parsed: ReturnType<typeof projectDemoRequest.safeParse>;
  try {
    const reader = request.body?.getReader();
    if (!reader) return projectDemoError("缺少请求内容。", 400);
    const bytes = new Uint8Array(8192);
    let length = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (part.value.length > bytes.length - length) {
        await reader.cancel();
        return projectDemoError("请求内容过大。", 413);
      }
      bytes.set(part.value, length);
      length += part.value.length;
    }
    parsed = projectDemoRequest.safeParse(
      JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))),
    );
  } catch {
    return projectDemoError("请求内容无效。", 400);
  }
  if (!parsed.success)
    return projectDemoError("请填写 2 到 1000 字的有效问题。", 400);
  const { action, ...input } = parsed.data;
  try {
    const upstream = await fetch(
      new URL("v1/" + action, origin.href.replace(/\/?$/, "/")),
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
        redirect: "error",
        signal: AbortSignal.timeout(95_000),
      },
    );
    if (!upstream.ok)
      return projectDemoError("专家服务暂时无法处理请求。", 502);
    const result = expertReply.safeParse(await upstream.json());
    if (!result.success) return projectDemoError("专家服务返回格式无效。", 502);
    return Response.json(result.data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return projectDemoError("专家服务连接超时或不可达。", 502);
  }
}
