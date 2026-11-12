import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { GuideCode } from "./GuideCode";
import type { GuideArticle } from "./types";

/** The tree is parsed, sanitized and validated by the build, never HTML strings. */
export function GuideContent({ article }: { article: GuideArticle }) {
  return (
    <div className="space-y-4 [&_h2]:scroll-mt-20 [&_h2]:pt-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h3]:scroll-mt-20 [&_h3]:pt-2 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:leading-7 [&_p]:text-foreground/90 [&_ol]:list-decimal [&_ol]:space-y-4 [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_li]:pl-2 [&_li]:leading-7 [&_li::marker]:font-semibold [&_li::marker]:text-primary [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_img]:max-w-full [&_img]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-4">
      {toJsxRuntime(article.content, {
        Fragment,
        jsx,
        jsxs,
        components: { code: GuideCode },
      })}
    </div>
  );
}
