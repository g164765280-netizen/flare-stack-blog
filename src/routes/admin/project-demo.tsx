import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen, Code2, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/project-demo")({
  component: ProjectDemoPage,
  loader: () => ({ title: "项目演示" }),
  head: () => ({ meta: [{ title: "项目演示" }] }),
});

type Scope = "all" | "paper" | "code";
type Source = {
  id: number;
  kind: "paper" | "code";
  title: string;
  location: string;
  url: string;
  snippet: string;
};
type Answer = {
  mode: "evidence" | "generated" | "no_evidence";
  answer: string;
  notice?: string;
  model?: string;
  retrieval_ms: number;
  generation_ms?: number;
  sources: Source[];
};

const examples = [
  "S2C 如何用对比学习处理异源影像？训练损失在仓库哪里定义？",
  "BIT 如何用 semantic token 建模双时相影像？代码中哪里实现？",
];

function ProjectDemoPage() {
  const [question, setQuestion] = useState(examples[0]);
  const [scope, setScope] = useState<Scope>("all");
  const [answer, setAnswer] = useState<Answer>();
  const [working, setWorking] = useState<"search" | "ask">();
  const [error, setError] = useState("");

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter;
    const action =
      button instanceof HTMLButtonElement && button.value === "search"
        ? "search"
        : "ask";
    if (working || question.trim().length < 2) return;
    setWorking(action);
    setError("");
    setAnswer(undefined);
    try {
      const query = async (kind: "search" | "ask") => {
        const response = await fetch("/api/project-demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question, scope, action: kind }),
        });
        const body = (await response.json()) as Answer & { error?: string };
        if (!response.ok) throw new Error(body.error || "专家服务暂不可用。");
        return body;
      };
      const evidence = await query("search");
      setAnswer(evidence);
      if (action === "ask" && evidence.sources.length)
        setAnswer(await query("ask"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法连接专家服务。");
    } finally {
      setWorking(undefined);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 py-2">
      <header className="fuwari-card-base space-y-2 p-6">
        <p className="text-sm fuwari-text-75">项目演示</p>
        <h1 className="text-2xl font-semibold fuwari-text-90">
          遥感变化检测领域专家
        </h1>
        <p className="text-sm fuwari-text-75">
          从论文原页和固定版本的代码仓库检索证据，也可以结合证据生成解读。
        </p>
      </header>
      <form
        className="fuwari-card-base space-y-4 p-6"
        onSubmit={(event) => void run(event)}
      >
        <label className="block space-y-2 text-sm font-medium">
          <span>问题</span>
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            required
            minLength={2}
            maxLength={1000}
            rows={3}
            className="block w-full rounded-lg border border-border bg-background p-3 text-foreground"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {examples.map((example, index) => (
            <button
              type="button"
              disabled={!!working}
              key={example}
              onClick={() => setQuestion(example)}
              className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted"
            >
              {index === 0 ? "S2C 异源变化" : "BIT 双时相语义令牌"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="mr-auto flex flex-col gap-1 text-sm">
            <span>检索范围</span>
            <select
              value={scope}
              onChange={(event) => setScope(event.target.value as Scope)}
              disabled={!!working}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="all">论文和仓库</option>
              <option value="paper">仅论文</option>
              <option value="code">仅仓库</option>
            </select>
          </label>
          <Button
            type="submit"
            variant="regular"
            value="search"
            disabled={!!working}
          >
            <Search size={16} />
            检索证据
          </Button>
          <Button
            type="submit"
            variant="primary"
            value="ask"
            disabled={!!working}
          >
            专家回答
          </Button>
        </div>
        {working && (
          <p role="status" className="text-sm fuwari-text-75">
            {working === "search"
              ? "正在检索论文和源码…"
              : "正在检索证据并等待模型回答…"}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </form>
      {answer && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="fuwari-card-base min-w-0 space-y-3 p-6">
            <h2 className="font-semibold">结果</h2>
            <p className="text-xs fuwari-text-75">
              检索 {answer.retrieval_ms} ms
              {answer.model &&
                ` · ${answer.model} · 生成 ${answer.generation_ms} ms`}
            </p>
            <p className="whitespace-pre-wrap break-words text-sm leading-7">
              {answer.answer ||
                answer.notice ||
                (answer.sources.length
                  ? "已找到可核对的证据。选择「专家回答」生成解读。"
                  : "当前语料里没有找到匹配证据。")}
            </p>
          </section>
          <section className="fuwari-card-base min-w-0 space-y-3 p-6">
            <h2 className="font-semibold">证据 · {answer.sources.length}</h2>
            {answer.sources.map((source, index) => (
              <article
                key={source.id}
                className="space-y-2 rounded-xl border border-border p-3"
              >
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start gap-2 break-words text-sm font-medium underline-offset-4 hover:underline"
                >
                  {source.kind === "paper" ? (
                    <BookOpen size={16} className="mt-0.5 shrink-0" />
                  ) : (
                    <Code2 size={16} className="mt-0.5 shrink-0" />
                  )}
                  <span className="min-w-0">
                    [{index + 1}] {source.title} · {source.location}
                  </span>
                  <ArrowUpRight size={14} className="shrink-0" />
                </a>
                <p className="whitespace-pre-wrap break-words text-xs leading-6 fuwari-text-75">
                  {source.snippet}
                </p>
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
