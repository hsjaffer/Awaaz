// src/events/kafka.js - Kafka client & topic definitions (Lab 8B & Task 4)
const { Kafka, logLevel } = require('kafkajs');
const config = require('../config/env');

const TOPICS = {
  VOICE_RECEIVED: 'voice.command.received',
  COMMAND_INTERPRETED: 'command.interpreted',
  COMMAND_CONFIRMED: 'command.confirmed',
  DOMAIN_EVENTS: 'domain.events',
  DLQ: 'awaaz.events.dlq',
};

const GROUPS = {
  PIPELINE: 'awaaz-pipeline-worker',
  EXECUTOR: 'awaaz-executor-worker',
  NOTIFICATION: 'awaaz-notification-worker',
  AUDIT: 'awaaz-audit-worker',
};

const kafka = new Kafka({
  clientId: 'awaaz-api',
  brokers: config.kafkaBrokers,
  logLevel: logLevel.WARN,
});

module.exports = { kafka, TOPICS, GROUPS };
