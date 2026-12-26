// src/events/producer.js - Kafka publisher with tenantId message key & correlationId header (Task 4)
const crypto = require('node:crypto');
const config = require('../config/env');
const { kafka, TOPICS } = require('./kafka');
const { logger, logAls } = require('../utils/logger');

let producer = null;
let ready = null;

async function connectProducer() {
  if (!config.kafkaEnabled) return null;
  if (!producer) producer = kafka.producer();
  if (!ready) ready = producer.connect();
  await ready;
  return producer;
}

async function publishEvent(topic, tenantId, payload, eventType = topic) {
  const correlationId = logAls.getStore()?.correlationId || '';
  const event = {
    eventId: crypto.randomUUID(),
    eventType,
    tenantId: String(tenantId),
    correlationId,
    at: new Date().toISOString(),
    ...payload,
  };

  if (!config.kafkaEnabled) {
    return { published: false, mode: 'inline', event };
  }

  try {
    const p = await connectProducer();
    await p.send({
      topic,
      messages: [
        {
          // Use tenantId as message key so events for one business stay ordered in the same partition!
          key: String(tenantId),
          value: JSON.stringify(event),
          headers: { 'x-correlation-id': correlationId, 'x-tenant-id': String(tenantId) },
        },
      ],
    });
    return { published: true, mode: 'kafka', event };
  } catch (err) {
    logger.error({ topic, err: err.message }, 'Kafka publish failed');
    return { published: false, mode: 'unavailable', error: err.message, event };
  }
}

async function publishToDlq(originalTopic, event, errorMsg) {
  if (!config.kafkaEnabled) return;
  try {
    const p = await connectProducer();
    await p.send({
      topic: TOPICS.DLQ,
      messages: [
        {
          key: String(event.tenantId || 'unknown'),
          value: JSON.stringify({
            failedTopic: originalTopic,
            error: errorMsg,
            failedAt: new Date().toISOString(),
            originalEvent: event,
          }),
        },
      ],
    });
  } catch (err) {
    logger.error({ err: err.message }, 'Failed to send message to DLQ');
  }
}

async function disconnectProducer() {
  if (producer) {
    await producer.disconnect().catch(() => {});
    producer = null;
    ready = null;
  }
}

module.exports = { publishEvent, publishToDlq, disconnectProducer, connectProducer };
