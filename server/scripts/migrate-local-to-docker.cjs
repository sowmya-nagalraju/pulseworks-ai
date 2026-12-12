
const { MongoClient } = require("mongodb");
const { EJSON } = require("bson");

const SOURCE_URI = "mongodb://127.0.0.1:27017";
const TARGET_URI = "mongodb://127.0.0.1:27018";
const DATABASE_NAME = "pulseworks";

function sameDocument(a, b) {
  return EJSON.stringify(a) === EJSON.stringify(b);
}

async function migrate() {
  const sourceClient = new MongoClient(SOURCE_URI);
  const targetClient = new MongoClient(TARGET_URI);

  try {
    console.log("Connecting to both databases...");

    await sourceClient.connect();
    await targetClient.connect();

    const sourceDb = sourceClient.db(DATABASE_NAME);
    const targetDb = targetClient.db(DATABASE_NAME);

    const sourceCollections = await sourceDb
      .listCollections({}, { nameOnly: false })
      .toArray();

    for (const info of sourceCollections) {
      const name = info.name;

      if (name.startsWith("system.")) continue;

      const sourceCollection = sourceDb.collection(name);

      const exists = await targetDb
        .listCollections({ name }, { nameOnly: true })
        .hasNext();

      if (!exists) {
        await targetDb.createCollection(name, info.options || {});
      }

      const targetCollection = targetDb.collection(name);

      console.log(`\nProcessing ${name}...`);

      const documents = await sourceCollection.find({}).toArray();

      let inserted = 0;
      let alreadyPresent = 0;

      for (const document of documents) {
        const existing = await targetCollection.findOne({
          _id: document._id,
        });

        if (existing) {
          if (!sameDocument(existing, document)) {
            throw new Error(
              `Different document already exists in ${name}. Migration stopped.`
            );
          }

          alreadyPresent++;
        } else {
          await targetCollection.insertOne(document);
          inserted++;
        }
      }

      const sourceIndexes = await sourceCollection
        .listIndexes()
        .toArray();

      const targetIndexes = await targetCollection
        .listIndexes()
        .toArray();

      const targetIndexNames = new Map(
        targetIndexes.map((index) => [index.name, index])
      );

      for (const sourceIndex of sourceIndexes) {
        if (sourceIndex.name === "_id_") continue;

        const existingIndex = targetIndexNames.get(sourceIndex.name);

        if (existingIndex) {
          const sameKey =
            EJSON.stringify(existingIndex.key) ===
            EJSON.stringify(sourceIndex.key);

          if (!sameKey) {
            throw new Error(
              `Index key conflict in ${name}: ${sourceIndex.name}`
            );
          }

          if (
            Boolean(existingIndex.unique) !==
            Boolean(sourceIndex.unique)
          ) {
            throw new Error(
              `Unique-index conflict in ${name}: ${sourceIndex.name}`
            );
          }

          if (
            existingIndex.expireAfterSeconds !== undefined &&
            sourceIndex.expireAfterSeconds === undefined
          ) {
            console.log(
              `Preserving existing destination TTL index: ${sourceIndex.name}`
            );
          } else if (
            existingIndex.expireAfterSeconds !==
            sourceIndex.expireAfterSeconds
          ) {
            throw new Error(
              `TTL-index conflict in ${name}: ${sourceIndex.name}`
            );
          }

          continue;
        }

        const { v, ns, background, ...options } = sourceIndex;

        await targetCollection.createIndex(
          options.key,
          options
        );
      }

      console.log(
        `${name}: inserted ${inserted}, already present ${alreadyPresent}`
      );
    }

    console.log("\nVerifying every source document...");

    for (const info of sourceCollections) {
      const name = info.name;

      if (name.startsWith("system.")) continue;

      const sourceCollection = sourceDb.collection(name);
      const targetCollection = targetDb.collection(name);

      const sourceDocuments = await sourceCollection.find({}).toArray();

      for (const document of sourceDocuments) {
        const copied = await targetCollection.findOne({
          _id: document._id,
        });

        if (!copied || !sameDocument(document, copied)) {
          throw new Error(
            `Verification failed for ${name}, document ${document._id}`
          );
        }
      }

      const targetCount = await targetCollection.countDocuments();

      if (targetCount !== sourceDocuments.length) {
        throw new Error(`Document count mismatch in ${name}.`);
      }

      console.log(
        `Verified ${name}: ${sourceDocuments.length} documents`
      );
    }

    console.log("\nSUCCESS: All source documents verified.");
    console.log("Original database was not modified.");
  } finally {
    await sourceClient.close();
    await targetClient.close();
  }
}

migrate().catch((error) => {
  console.error("\nMIGRATION FAILED:", error.message);
  process.exitCode = 1;
});
