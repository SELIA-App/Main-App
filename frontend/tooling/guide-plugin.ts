import { resolve, sep } from "node:path";
import type { Plugin } from "vite";
import { guideFiles, loadGuideCatalog } from "./guide-content.ts";

const moduleId = "virtual:guide-articles";
const resolvedId = `\0${moduleId}`;

/** Compile and validate the repository's Markdown before it enters the app. */
export function guideArticlesPlugin(): Plugin {
  let directory: string;
  return {
    name: "guide-articles",
    configResolved(config) {
      directory = resolve(config.root, "content/guides");
    },
    resolveId(id) {
      if (id === moduleId) return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return;
      for (const filename of guideFiles(directory)) this.addWatchFile(filename);
      return `export default ${JSON.stringify(loadGuideCatalog(directory))};`;
    },
    configureServer(server) {
      server.watcher.add(directory);
      const onChange = (filename: string) => {
        if (
          !resolve(filename).startsWith(`${directory}${sep}`) ||
          !filename.endsWith(".md")
        )
          return;
        const module = server.moduleGraph.getModuleById(resolvedId);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher
        .on("add", onChange)
        .on("change", onChange)
        .on("unlink", onChange);
      server.httpServer?.once("close", () => {
        server.watcher
          .off("add", onChange)
          .off("change", onChange)
          .off("unlink", onChange);
      });
    },
  };
}
