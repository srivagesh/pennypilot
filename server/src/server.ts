import app from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
    console.log('Connected to MongoDB');

    const server = app.listen(env.PORT, () => {
      console.log(`PennyPilot API listening on http://localhost:${env.PORT}/api/v1`);
    });

    const shutdown = async (signal: string) => {
      console.log(`Received ${signal}, shutting down gracefully...`);
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
  } catch (err) {
    console.error('Failed to start PennyPilot API:', err);
    process.exit(1);
  }
}

void bootstrap();
