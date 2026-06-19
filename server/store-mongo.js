// MongoDB store backend (async API). Used when MONGODB_URI is set.
// Connection is cached on globalThis so warm serverless invocations reuse it.
const { MongoClient } = require('mongodb');

const URI = process.env.MONGODB_URI;
const DB_NAME = process.env.MONGODB_DB || 'forageria';

let _conn = globalThis.__forageriaMongo;
async function db() {
  if (_conn) return _conn;
  if (!globalThis.__forageriaMongoPromise) {
    const client = new MongoClient(URI, { maxPoolSize: 5 });
    globalThis.__forageriaMongoPromise = client.connect().then(async (c) => {
      const database = c.db(DB_NAME);
      await Promise.all([
        database.collection('scores').createIndex({ score: -1 }).catch(() => {}),
        database.collection('chat').createIndex({ at: 1 }).catch(() => {}),
      ]);
      _conn = database; globalThis.__forageriaMongo = database;
      return database;
    });
  }
  return globalThis.__forageriaMongoPromise;
}

module.exports = {
  async getUser(username) {
    const d = await db();
    return d.collection('users').findOne({ _id: username.toLowerCase() });
  },
  async createUser(username, record) {
    const d = await db();
    await d.collection('users').insertOne({ _id: username.toLowerCase(), ...record });
  },
  async linkWallet(username, address, did) {
    const d = await db();
    await d.collection('users').updateOne({ _id: username.toLowerCase() },
      { $set: { wallet: address, privyDid: did, walletAt: Date.now() } });
  },
  async getSave(username) {
    const d = await db();
    return d.collection('saves').findOne({ _id: username.toLowerCase() });
  },
  async setSave(username, state) {
    const d = await db();
    await d.collection('saves').updateOne({ _id: username.toLowerCase() },
      { $set: { state, updatedAt: Date.now() } }, { upsert: true });
  },
  async submitScore(username, score, level) {
    const d = await db();
    const key = username.toLowerCase();
    const existing = await d.collection('scores').findOne({ _id: key });
    if (!existing || score > existing.score) {
      await d.collection('scores').updateOne({ _id: key },
        { $set: { username: key, display: username, score, level, at: Date.now() } }, { upsert: true });
    }
  },
  async topScores(n = 20) {
    const d = await db();
    return d.collection('scores').find({}).sort({ score: -1 }).limit(n).toArray();
  },
  async addChat(msg) {
    const d = await db();
    await d.collection('chat').insertOne(msg);
  },
  async getChat(n = 80) {
    const d = await db();
    const rows = await d.collection('chat').find({}).sort({ at: -1 }).limit(n).toArray();
    return rows.reverse();
  },
};
