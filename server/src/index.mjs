import { configuration } from './config.mjs';
import { createApplication } from './app.mjs';

const config = configuration();
const app = await createApplication(config);
app.server.listen(config.port,config.host,()=>console.log(`ClariBuddy API listening on ${config.host}:${config.port}`));
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{ await app.close(); process.exit(0); });
