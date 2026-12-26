// src/events/workers.js - Kafka consumer groups: pipeline, executor, notification & audit (Task 4)
// Run standalone with: npm run workers   (when KAFKA_ENABLED=true and Kafka is running)
require('dotenv').config({ quiet: true });
const config = require('../config/env');
const { connectDB } = require('../config/db');
const { kafka, TOPICS, GROUPS } = require('./kafka');
const { publishEvent, publishToDlq } = require('./producer');
const { runWithTenant } = require('../tenancy/context');
const { logAls, logger } = require('../utils/logger');
const ProcessedEvent = require('../models/ProcessedEvent');
const AuditLog = require('../models/AuditLog');
const voiceService = require('../services/voice.service');
const { invalidateDashboard } = require('../services/dashboard.service');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Idempotent retry wrapper: skips duplicate eventIds, retries 3x with backoff, then sends to DLQ
async function handleWithIdempotencyAndRetry(consumerGroup, topic, event, handler) {
  const key = `${consumerGroup}:${event.eventId}`;
  try {
    await ProcessedEvent.create({ eventId: key, consumerGroup, topic });
  } catch (err) {
    if (err.code === 11000) {
      logger.info({ eventId: event.eventId, consumerGroup }, 'duplicate Kafka event ignored');
      return;
    }
    throw err;
  }

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await logAls.run({ correlationId: event.correlationId, tenantId: event.tenantId }, () => handler());
      return;
    } catch (err) {
      logger.warn({ attempt, topic, err: err.message }, 'consumer handler failed');
      if (attempt < 3) await sleep(200 * 2 ** (attempt - 1));
      else {
        logger.error({ topic, eventId: event.eventId }, 'sending failed event to DLQ');
        await ProcessedEvent.deleteOne({ eventId: key }).catch(() => {});
        await publishToDlq(topic, event, err.message);
      }
    }
  }
}

async function startWorkers() {
  await connectDB(config.mongoUri);

  // 1. Pipeline worker: voice.command.received -> AI stages -> command.interpreted
  const pipelineConsumer = kafka.consumer({ groupId: GROUPS.PIPELINE });
  await pipelineConsumer.connect();
  await pipelineConsumer.subscribe({ topic: TOPICS.VOICE_RECEIVED, fromBeginning: false });
  await pipelineConsumer.run({
    eachMessage: async ({ topic, message }) => {
      const event = JSON.parse(message.value.toString());
      await handleWithIdempotencyAndRetry(GROUPS.PIPELINE, topic, event, async () => {
        const cmd = await runWithTenant(event.tenantId, () =>
          voiceService.processCommandRecord(event.commandId, {
            audioPath: event.audioPath,
            mockTranscript: event.mockTranscript,
            language: event.language,
          })
        );
        await publishEvent(TOPICS.COMMAND_INTERPRETED, event.tenantId, {
          commandId: event.commandId,
          status: cmd?.status || 'failed',
        });
      });
    },
  });

  // 2. Executor worker: command.confirmed -> executes catalogue actions -> domain.events
  const executorConsumer = kafka.consumer({ groupId: GROUPS.EXECUTOR });
  await executorConsumer.connect();
  await executorConsumer.subscribe({ topic: TOPICS.COMMAND_CONFIRMED, fromBeginning: false });
  await executorConsumer.run({
    eachMessage: async ({ topic, message }) => {
      const event = JSON.parse(message.value.toString());
      await handleWithIdempotencyAndRetry(GROUPS.EXECUTOR, topic, event, async () => {
        await runWithTenant(event.tenantId, () =>
          voiceService.executeConfirmedCommand(event.commandId, {
            onDomainEvent: async (tId, domainEvt) => {
              await publishEvent(TOPICS.DOMAIN_EVENTS, tId, domainEvt, domainEvt.eventType);
            },
          })
        );
      });
    },
  });

  // 3. Notification worker: invalidates Redis cache & delivers simulated customer notification log
  const notificationConsumer = kafka.consumer({ groupId: GROUPS.NOTIFICATION });
  await notificationConsumer.connect();
  await notificationConsumer.subscribe({ topic: TOPICS.DOMAIN_EVENTS, fromBeginning: false });
  await notificationConsumer.run({
    eachMessage: async ({ topic, message }) => {
      const event = JSON.parse(message.value.toString());
      await handleWithIdempotencyAndRetry(GROUPS.NOTIFICATION, topic, event, async () => {
        await invalidateDashboard(event.tenantId);
        logger.info({ eventType: event.eventType }, 'notification & cache invalidation processed');
      });
    },
  });

  // 4. Audit worker: records EVERY event across all topics
  const auditConsumer = kafka.consumer({ groupId: GROUPS.AUDIT });
  await auditConsumer.connect();
  await auditConsumer.subscribe({
    topics: [TOPICS.VOICE_RECEIVED, TOPICS.COMMAND_INTERPRETED, TOPICS.COMMAND_CONFIRMED, TOPICS.DOMAIN_EVENTS],
    fromBeginning: false,
  });
  await auditConsumer.run({
    eachMessage: async ({ topic, message }) => {
      const event = JSON.parse(message.value.toString());
      await handleWithIdempotencyAndRetry(GROUPS.AUDIT, topic, event, async () => {
        await AuditLog.create({
          eventId: event.eventId,
          eventType: event.eventType || topic,
          tenantId: event.tenantId,
          correlationId: event.correlationId || '',
          payload: event,
        });
      });
    },
  });

  logger.info('All 4 Kafka consumer groups started successfully');
}

if (require.main === module) {
  startWorkers().catch((err) => {
    console.error('Worker startup failed:', err.message);
    process.exit(1);
  });
}

module.exports = { startWorkers, handleWithIdempotencyAndRetry };
