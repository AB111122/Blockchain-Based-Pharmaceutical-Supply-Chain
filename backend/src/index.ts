import "./modulePaths";
import http from "http";
import { config } from "./config";
import { prisma } from "./db";
import { wsHub } from "./services/websocket";
import { chainIndexer } from "./blockchain/indexer";
import { createApp } from "./app";

const app = createApp();

if (!process.env.VERCEL) {
  const server = http.createServer(app);
  wsHub.attach(server);

  async function bootstrap() {
    server.listen(config.port, () => {
      console.log(`🏥 PharmaChain Backend API listening on http://localhost:${config.port}`);
      console.log(`📡 WebSocket endpoint active on ws://localhost:${config.port}/ws`);
    });

    await chainIndexer.start();
  }

  bootstrap().catch((err) => {
    console.error("Fatal backend startup error:", err);
    process.exit(1);
  });

  process.on("SIGINT", async () => {
    chainIndexer.stop();
    await prisma.$disconnect();
    process.exit(0);
  });
}

export default app;
