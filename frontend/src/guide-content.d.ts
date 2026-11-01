declare module "virtual:guide-articles" {
  const articles: readonly import("./ui/pages/guide/types").GuideArticle[];
  export default articles;
}
