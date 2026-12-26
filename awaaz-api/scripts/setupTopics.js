// scripts/setupTopics.js - Create Kafka topics + DLQ (Lab 8B & Task 4)
require('dotenv').config({ quiet: true });
const { kafka, TOPICS } = require('../src/events/kafka');

(async () => {
  const admin = kafka.admin();
  await admin.connect();
  await admin.createTopics({
    waitForLeaders: true,
    topics: [
      { topic: TOPICS.VOICE_RECEIVED, numPartitions: 3 },
      { topic: TOPICS.COMMAND_INTERPRETED, numPartitions: 3 },
      { topic: TOPICS.COMMAND_CONFIRMED, numPartitions: 3 },
      { topic: TOPICS.DOMAIN_EVENTS, numPartitions: 3 },
      { topic: TOPICS.DLQ, numPartitions: 1 },
    ],
  });
  console.log('Kafka topics created:', Object.values(TOPICS).join(', '));
  await admin.disconnect();
})().catch((err) => {
  console.error('Topic setup failed:', err.message);
  process.exit(1);
});
