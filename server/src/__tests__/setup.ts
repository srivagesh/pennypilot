import fs from 'fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongoServer: MongoMemoryServer;

const LOCAL_MONGOD = 'C:\\Program Files\\MongoDB\\Server\\9.0\\bin\\mongod.exe';

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_pennypilot_suites';

  const systemBinary = fs.existsSync(LOCAL_MONGOD) ? LOCAL_MONGOD : undefined;
  mongoServer = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  await mongoose.connect(mongoServer.getUri());
}, 120000);

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
