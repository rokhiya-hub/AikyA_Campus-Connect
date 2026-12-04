const mongoose = require("mongoose");

let cachedReplicaSupport = null;

async function supportsTransactions() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return false;
  if (cachedReplicaSupport !== null) return cachedReplicaSupport;
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    cachedReplicaSupport = Boolean(hello?.setName || hello?.msg === "isdbgrid");
  } catch {
    cachedReplicaSupport = false;
  }
  return cachedReplicaSupport;
}

/**
 * Executes multi-step project mutations inside a MongoDB ACID transaction when
 * running on a replica set/sharded cluster, and uses compensating rollbacks
 * when running on standalone MongoDB or in-memory test models.
 */
async function runWithTransaction(work) {
  if (await supportsTransactions()) {
    return mongoose.connection.transaction(async (session) => {
      const registerRollback = () => {};
      return work({ session, registerRollback, transactional: true });
    });
  }

  const rollbacks = [];
  const registerRollback = (fn) => {
    if (typeof fn === "function") rollbacks.push(fn);
  };

  try {
    return await work({ session: null, registerRollback, transactional: false });
  } catch (err) {
    for (let i = rollbacks.length - 1; i >= 0; i -= 1) {
      try {
        await rollbacks[i]();
      } catch {
        // Best-effort rollback on standalone fallback; preserve original failure.
      }
    }
    throw err;
  }
}

module.exports = { runWithTransaction, supportsTransactions };
