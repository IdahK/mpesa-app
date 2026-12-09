import { createApp } from "./app";
import { createContainer } from "./composition/container";
import { env } from "./config/env";

const container = createContainer();
const app = createApp(container);

app.listen(env.port, () => {
    console.log(`Server running on http://localhost:${env.port}`);
    console.log(`Persistence: ${env.dbProvider}`);
});
