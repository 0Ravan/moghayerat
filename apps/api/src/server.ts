import { buildApp } from './app';
import { startWorker } from './worker';
import { config } from './config';

const app = buildApp();
const stop = config.workerEnabled ? startWorker() : () => {};
app.listen({ port: config.port, host: '0.0.0.0' }).catch((e) => { console.error(e); process.exit(1); });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { stop(); await app.close(); process.exit(0); });
