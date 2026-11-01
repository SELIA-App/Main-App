import { useState } from "react";
import {
  Link,
  Outlet,
  useParams,
  useRouterState,
} from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, Search } from "lucide-react";
import { useMe } from "@/application/me";
import { useAuth } from "@/ui/hooks/useAuth";
import { BackofficeAccessScreen } from "@/ui/components/BackofficeAccessScreen";
import { ModuleSidebarShell } from "@/ui/components/ModuleSidebarShell";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/ui/components/ui/sidebar";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { PageTitle } from "@/ui/components/ui/typography";
import {
  BACKOFFICE_MODULES,
  hasBackofficeAccess,
} from "@/ui/lib/backofficeModules";
import { readableGuideArticles, type GuideArticle } from "./articles";

export function GuideLayout() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const me = useMe(isAuthenticated);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const articles = readableGuideArticles(me.data?.scopes ?? []);
  const access = isLoading ? (
    <BackofficeAccessScreen state="loading" />
  ) : !isAuthenticated ? (
    <BackofficeAccessScreen
      state="login"
      onLogin={() => login(window.location.pathname)}
    />
  ) : me.isLoading ? (
    <BackofficeAccessScreen state="loading" />
  ) : me.isError ? (
    <BackofficeAccessScreen
      state="error"
      error={me.error}
      onRetry={() => void me.refetch()}
      retrying={me.isFetching}
      onLogin={() => login(window.location.pathname)}
    />
  ) : !hasBackofficeAccess(me.data) ? (
    <BackofficeAccessScreen state="no-access" />
  ) : null;

  if (access)
    return <main className="mx-auto max-w-3xl px-4 py-10">{access}</main>;

  return (
    <ModuleSidebarShell
      title="Ръководство"
      subtitle={
        <span className="text-xs text-muted-foreground">
          Практически насоки за работа
        </span>
      }
      nav={
        <>
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.replace(/\/$/, "") === "/guide"}
                >
                  <Link to="/guide">
                    <BookOpen className="size-4" />
                    <span>Всички ръководства</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
          {BACKOFFICE_MODULES.filter((module) =>
            articles.some((article) => article.moduleId === module.id),
          ).map((module) => (
            <SidebarGroup key={module.id}>
              <SidebarGroupLabel>{module.label}</SidebarGroupLabel>
              <SidebarMenu>
                {articles
                  .filter((article) => article.moduleId === module.id)
                  .map((article) => (
                    <SidebarMenuItem key={article.slug}>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname === `/guide/${article.slug}`}
                        className="h-auto min-h-10 py-2 [&>span:last-child]:whitespace-normal"
                      >
                        <Link
                          to="/guide/$articleSlug"
                          params={{ articleSlug: article.slug }}
                        >
                          <span>{article.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </>
      }
    >
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-10">
        <div className="mx-auto max-w-4xl">
          <Outlet />
        </div>
      </main>
    </ModuleSidebarShell>
  );
}

export function GuideIndexPage() {
  const me = useMe();
  const [search, setSearch] = useState("");
  const articles = readableGuideArticles(me.data?.scopes ?? []);
  const terms = search
    .trim()
    .toLocaleLowerCase("bg")
    .split(/\s+/)
    .filter(Boolean);
  const visible = articles.filter((article) => {
    const module = BACKOFFICE_MODULES.find(
      (module) => module.id === article.moduleId,
    );
    const text =
      `${module?.label} ${article.title} ${article.summary} ${JSON.stringify(article.sections)}`.toLocaleLowerCase(
        "bg",
      );
    return terms.every((term) => text.includes(term));
  });

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <BookOpen className="size-6" aria-hidden="true" />
        </span>
        <PageTitle>Ръководство</PageTitle>
        <p className="max-w-2xl leading-relaxed text-muted-foreground">
          Намерете насоки за задачата, която ви предстои — кога се изпълнява,
          как да я завършите и какво означават различните възможности.
        </p>
      </header>
      {articles.length > 0 ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Търсене в ръководството"
            placeholder="Какво искате да направите?"
            className="pl-10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      ) : null}
      <div aria-live="polite" className="sr-only">
        Намерени ръководства: {visible.length}
      </div>
      {BACKOFFICE_MODULES.filter((module) =>
        visible.some((article) => article.moduleId === module.id),
      ).map((module) => {
        const Icon = module.icon;
        return (
          <section
            key={module.id}
            className="space-y-4"
            aria-labelledby={`guide-module-${module.id}`}
            data-accent={module.accent}
          >
            <h2
              id={`guide-module-${module.id}`}
              className="flex items-center gap-2 text-xl font-semibold"
            >
              <Icon className="size-5 text-primary" aria-hidden="true" />
              {module.label}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {visible
                .filter((article) => article.moduleId === module.id)
                .map((article) => (
                  <ArticleCard key={article.slug} article={article} />
                ))}
            </div>
          </section>
        );
      })}
      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <h2 className="font-semibold">
            {articles.length === 0
              ? "Все още няма ръководства за вашите задачи"
              : "Няма намерени ръководства"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {articles.length === 0
              ? "Тук ще виждате указанията за дейностите, до които имате достъп."
              : "Опитайте с друга дума или изчистете търсенето."}
          </p>
          {search ? (
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => setSearch("")}
            >
              Изчисти търсенето
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ArticleCard({ article }: { article: GuideArticle }) {
  return (
    <Link
      to="/guide/$articleSlug"
      params={{ articleSlug: article.slug }}
      className="group flex flex-col rounded-xl border bg-card p-6 shadow-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <h3 className="text-lg font-semibold leading-snug">{article.title}</h3>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">
        {article.summary}
      </p>
      <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary">
        Прочетете насоките
        <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  );
}

export function GuideArticlePage() {
  const { articleSlug } = useParams({ strict: false });
  const me = useMe();
  // Filter before resolving the slug: a direct link must respect the same audience as the index.
  const articles = readableGuideArticles(me.data?.scopes ?? []);
  const article = articles.find((article) => article.slug === articleSlug);
  if (!article)
    return (
      <div className="space-y-4">
        <PageTitle>Ръководството не е достъпно</PageTitle>
        <p className="text-muted-foreground">
          Адресът е невалиден или нямате достъп до тази задача.
        </p>
        <Button asChild variant="outline">
          <Link to="/guide">Към ръководството</Link>
        </Button>
      </div>
    );
  const module = BACKOFFICE_MODULES.find(
    (module) => module.id === article.moduleId,
  )!;
  return (
    <article className="mx-auto max-w-3xl space-y-8" key={article.slug}>
      <Link
        to="/guide"
        className="inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Всички ръководства
      </Link>
      <header className="space-y-3">
        <p className="text-sm font-semibold text-primary">{module.label}</p>
        <PageTitle>{article.title}</PageTitle>
        <p className="text-lg leading-relaxed text-muted-foreground">
          {article.summary}
        </p>
      </header>
      <nav
        aria-label="Съдържание"
        className="rounded-xl border bg-muted/30 p-5"
      >
        <p className="mb-3 text-sm font-semibold">Съдържание</p>
        <ul className="space-y-2">
          {article.sections.map((section, index) => (
            <li key={section.title}>
              <a
                className="text-sm text-primary underline-offset-4 hover:underline"
                href={`#section-${index}`}
              >
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {article.sections.map((section, index) => (
        <section
          id={`section-${index}`}
          key={section.title}
          className="scroll-mt-20 space-y-4"
          aria-labelledby={`heading-${index}`}
        >
          <h2
            id={`heading-${index}`}
            className="text-xl font-semibold tracking-tight"
          >
            {section.title}
          </h2>
          {section.steps ? (
            <ol className="list-decimal space-y-4 pl-6 marker:font-semibold marker:text-primary">
              {section.steps.map((step) => (
                <li key={step} className="pl-2 leading-7">
                  {step}
                </li>
              ))}
            </ol>
          ) : null}
          {section.paragraphs?.map((paragraph) => (
            <p key={typeof paragraph === "string" ? paragraph : paragraph.text} className="leading-7 text-foreground/90">
              {typeof paragraph === "string" ? paragraph : <strong>{paragraph.text}</strong>}
            </p>
          ))}
          {section.choices ? (
            <dl className="divide-y rounded-xl border bg-card px-5">
              {section.choices.map((choice) => (
                <div key={choice.label} className="py-4">
                  <dt className="font-semibold">{choice.label}</dt>
                  <dd className="mt-1 leading-7 text-muted-foreground">
                    {choice.explanation}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </section>
      ))}
      <footer className="space-y-3 border-t pt-6">
        <p className="text-sm font-semibold">Още по темата</p>
        {articles
          .filter(
            (other) =>
              other.moduleId === article.moduleId &&
              other.slug !== article.slug,
          )
          .map((other) => (
            <Link
              key={other.slug}
              to="/guide/$articleSlug"
              params={{ articleSlug: other.slug }}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg border p-4 text-sm font-medium hover:bg-accent"
            >
              {other.title}
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          ))}
      </footer>
    </article>
  );
}
