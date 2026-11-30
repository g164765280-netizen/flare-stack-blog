import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/ui/page-heading";

export const Route = createFileRoute("/admin/project-demo")({
  loader: () => ({ title: "项目演示" }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.title }] }),
  component: ProjectDemos,
});

function ProjectDemos() {
  return (
    <section className="mx-auto w-full max-w-5xl space-y-5">
      <PageHeader title="项目演示" />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <li>
          <a
            href="/api/project-demo/open"
            target="_blank"
            rel="noopener noreferrer"
            className="fuwari-card-base group flex h-full min-h-36 flex-col justify-between gap-5 p-5 ring-1 ring-transparent transition hover:ring-primary/40 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/12 text-primary">
                <BookOpen size={20} aria-hidden />
              </span>
              <ArrowUpRight
                size={18}
                className="text-muted-foreground group-hover:text-primary"
                aria-hidden
              />
            </span>
            <span>
              <span className="block font-semibold">科研 Agent</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                在新标签页打开 RS-Agent 工作台
              </span>
            </span>
          </a>
        </li>
      </ul>
      <p className="text-sm text-muted-foreground">
        云端地址未设置时，入口打开这台电脑上已启动的工作台。
      </p>
    </section>
  );
}
