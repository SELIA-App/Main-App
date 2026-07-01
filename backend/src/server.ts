import { createServerDependencies } from "./bootstrap/create-server-dependencies";
import { env } from "./config/env";
import { createApp } from "./http/create-app";

const dependencies = createServerDependencies();
const app = createApp(dependencies);

export default {
  fetch: app.fetch,
  port: env.PORT,
};
