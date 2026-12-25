import { DatabaseSync } from "node:sqlite";
import { MongoClient } from "mongodb";

export type Account = {
  _id: string;
  email: string;
  hash: string;
  session: string;
  expires: number;
  revision: number;
  state: Record<string, unknown>;
};
export interface Store {
  find(field: "email" | "session", value: string): Promise<Account | null>;
  create(account: Account): Promise<boolean>;
  login(id: string, session: string, expires: number): Promise<boolean>;
  save(
    session: string,
    revision: number,
    state: Account["state"],
  ): Promise<boolean>;
  revoke(session: string, remove: boolean): Promise<void>;
  close(): Promise<void>;
}
export async function openStore(
  uri = process.env.MONGODB_URI,
  path = process.env.DB_FILE ||
    (process.env.NODE_ENV === "test" ? ":memory:" : "arthlens.sqlite"),
): Promise<Store> {
  if (uri) {
    const client = await new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    }).connect();
    const users = client.db().collection<Account>("accounts");
    await users.createIndex({ email: 1 }, { unique: true });
    await users.createIndex(
      { session: 1 },
      { unique: true, partialFilterExpression: { session: { $gt: "" } } },
    );
    return {
      find: (field, value) => users.findOne({ [field]: value }),
      async create(doc) {
        try {
          await users.insertOne(doc);
          return true;
        } catch (e: any) {
          if (e.code === 11000) return false;
          throw e;
        }
      },
      async login(_id, session, expires) {
        return !!(
          await users.updateOne({ _id }, { $set: { session, expires } })
        ).matchedCount;
      },
      async save(session, revision, state) {
        return !!(
          await users.updateOne(
            { session, revision, expires: { $gt: Date.now() } },
            { $set: { state }, $inc: { revision: 1 } },
          )
        ).matchedCount;
      },
      async revoke(session, remove) {
        if (remove) await users.deleteOne({ session });
        else
          await users.updateOne(
            { session },
            { $set: { session: "", expires: 0 } },
          );
      },
      close: () => client.close(),
    };
  }
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS accounts (_id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,session TEXT,expires INTEGER,revision INTEGER,state TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS by_session ON accounts(session) WHERE session!='';`);
  return {
    async find(field, value) {
      const row = db
        .prepare(
          "SELECT * FROM accounts WHERE " +
            (field === "session" ? "session" : "email") +
            "=?",
        )
        .get(value);
      return row
        ? ({ ...row, state: JSON.parse(String(row.state)) } as Account)
        : null;
    },
    async create(a) {
      return !!db
        .prepare(
          "INSERT INTO accounts VALUES (?,?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING",
        )
        .run(
          a._id,
          a.email,
          a.hash,
          a.session,
          a.expires,
          a.revision,
          JSON.stringify(a.state),
        ).changes;
    },
    async login(id, session, expires) {
      return !!db
        .prepare("UPDATE accounts SET session=?,expires=? WHERE _id=?")
        .run(session, expires, id).changes;
    },
    async save(session, revision, state) {
      return !!db
        .prepare(
          "UPDATE accounts SET state=?,revision=revision+1 WHERE session=? AND revision=? AND expires>?",
        )
        .run(JSON.stringify(state), session, revision, Date.now()).changes;
    },
    async revoke(session, remove) {
      db.prepare(
        remove
          ? "DELETE FROM accounts WHERE session=?"
          : "UPDATE accounts SET session='',expires=0 WHERE session=?",
      ).run(session);
    },
    async close() {
      db.close();
    },
  };
}
