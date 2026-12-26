// src/services/voice.service.js - Voice command lifecycle, audio retention, confirmation & execution (Tasks 1, 2, 4)
const fs = require('node:fs');
const mongoose = require('mongoose');
const config = require('../config/env');
const VoiceCommand = require('../models/VoiceCommand');
const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/ApiError');
const { currentTenant } = require('../tenancy/context');
const { getLang } = require('../utils/i18n');
const { runVoicePipeline } = require('../ai/pipeline');
const { ACTION_ICONS } = require('../ai/actionCatalogue');
const businessService = require('./business.service');
const { logger } = require('../utils/logger');

// Audio Retention Policy (Task 3): Delete raw audio files immediately after processing!
function deleteAudioFile(filePath) {
  if (!filePath || !config.audioDeleteAfterProcess) return false;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return true;
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed to delete raw audio file');
    return false;
  }
}

// Check if any action references an unknown or ambiguous customer name
async function inspectCustomerAmbiguities(actions, language) {
  const lang = getLang(language);
  const options = [];
  let message = '';

  for (let i = 0; i < actions.length; i += 1) {
    const act = actions[i];
    if (!['CREATE_INVOICE', 'RECORD_PAYMENT', 'APPLY_DISCOUNT', 'SEND_REMINDER', 'SEND_NOTIFICATION'].includes(act.type)) continue;
    if (act.customerId) continue;

    const resolved = await businessService.resolveCustomer({ customerName: act.customerName });
    if (resolved.found) {
      act.customerId = resolved.customer._id.toString();
      act.customerName = resolved.customer.name;
    } else if (resolved.ambiguous) {
      message = lang.labels.chooseCustomer;
      options.push({
        actionIndex: i,
        type: 'ambiguous',
        customerName: act.customerName,
        candidates: resolved.matches.map((c) => ({ id: c._id.toString(), name: c.name, phone: c.phone })),
      });
    } else {
      message = lang.labels.customerNotFound;
      options.push({
        actionIndex: i,
        type: 'not_found',
        customerName: act.customerName,
        candidates: [],
      });
    }
  }

  return { actions, options, message };
}

function summarizeAction(action) {
  const icon = ACTION_ICONS[action.type] || '✨';
  switch (action.type) {
    case 'CREATE_INVOICE':
      return { icon, label: `Invoice Rs. ${action.amount}`, detail: `${action.customerName} • ${action.item}` };
    case 'RECORD_PAYMENT':
      return { icon, label: `Payment Rs. ${action.amount}`, detail: `${action.customerName} • ${action.method}` };
    case 'APPLY_DISCOUNT':
      return { icon, label: `Discount Rs. ${action.amount}`, detail: `${action.customerName}` };
    case 'UPDATE_STOCK':
      return { icon, label: `+${action.quantity} ${action.unit}`, detail: `${action.item} @ Rs. ${action.unitPrice}` };
    case 'CREATE_CUSTOMER':
      return { icon, label: `Add ${action.name}`, detail: action.phone };
    case 'SEND_REMINDER':
      return { icon, label: 'Send Reminder', detail: action.customerName };
    case 'SEND_NOTIFICATION':
      return { icon, label: 'Send Message', detail: `${action.customerName} • ${action.message}` };
    case 'RECORD_EXPENSE':
      return { icon, label: `Paid Rs. ${action.amount}`, detail: `${action.recipient} (${action.category || 'general'})` };
    case 'QUERY_TODAY_SALES':
      return { icon, label: "Today's Sales", detail: 'Show report' };
    case 'QUERY_PENDING_DUES':
      return { icon, label: 'Pending Dues', detail: 'Who owes money' };
    case 'QUERY_BEST_CUSTOMER':
      return { icon, label: 'Best Customer', detail: 'Top buyer' };
    default:
      return { icon, label: action.type, detail: '' };
  }
}

async function processCommandRecord(cmdId, { audioPath, mockTranscript, language, emit }) {
  const tenantId = currentTenant();
  const cmd = await VoiceCommand.findById(cmdId);
  if (!cmd) return null;

  if (emit) emit(tenantId, 'command:status', { id: cmd._id.toString(), status: 'understanding' });

  let customerNames = [];
  try {
    const custs = await businessService.listCustomers();
    customerNames = custs.map((c) => c.name);
  } catch {
    // optional prompt hint
  }

  let result;
  let deleted = false;
  try {
    result = await runVoicePipeline({ audioPath, mockTranscript, language, customerNames });
  } finally {
    deleted = deleteAudioFile(audioPath);
  }

  cmd.audioDeleted = deleted || !audioPath;
  cmd.transcript = result.transcript;
  cmd.englishText = result.englishText;
  cmd.confidence = result.confidence;
  cmd.models = result.models || {};
  cmd.schemaValidated = Boolean(result.schemaValidated);

  if (result.status === 'low_confidence') {
    cmd.status = 'needs_clarification';
    cmd.clarificationMessage = result.clarification;
  } else if (result.status === 'needs_clarification') {
    cmd.status = 'needs_clarification';
    cmd.clarificationMessage = result.clarification;
  } else if (result.status === 'unsupported') {
    cmd.status = 'unsupported';
    cmd.clarificationMessage = result.clarification;
    // Log unsupported requests honestly (Task 1)
    await AuditLog.create({
      eventType: 'command.unsupported',
      tenantId,
      correlationId: cmd.correlationId,
      payload: { transcript: cmd.transcript, englishText: cmd.englishText },
    });
  } else {
    const inspected = await inspectCustomerAmbiguities(result.actions, language);
    cmd.actions = inspected.actions.map((a) => ({ ...a, summary: summarizeAction(a) }));
    cmd.ambiguityOptions = inspected.options;
    cmd.clarificationMessage = inspected.message;
    cmd.status = 'ready_to_confirm';
    cmd.expiresAt = new Date(Date.now() + config.pendingActionTtlMinutes * 60 * 1000);
  }

  await cmd.save();

  if (emit) {
    emit(tenantId, 'command:status', {
      id: cmd._id.toString(),
      status: cmd.status,
      command: cmd.toJSON(),
    });
  }

  return cmd;
}

async function executeConfirmedCommand(cmdId, { emit, onDomainEvent } = {}) {
  const tenantId = currentTenant();
  const cmd = await VoiceCommand.findById(cmdId);
  if (!cmd) throw ApiError.notFound('Voice command not found');

  if (cmd.status === 'done') return { command: cmd, results: cmd.resultSummary, domainEvents: [] };
  if (cmd.status === 'cancelled') throw ApiError.conflict('ALREADY_CANCELLED', 'This command was cancelled');
  if (cmd.status === 'expired' || (cmd.expiresAt && cmd.expiresAt.getTime() < Date.now())) {
    cmd.status = 'expired';
    await cmd.save();
    throw ApiError.conflict('COMMAND_EXPIRED', 'Pending confirmation expired. Please speak again.');
  }
  if (!['ready_to_confirm', 'confirmed'].includes(cmd.status)) {
    throw ApiError.unprocessable(`Cannot confirm a command in status '${cmd.status}'`);
  }

  // Block execution if unresolved customer ambiguities remain
  if (cmd.ambiguityOptions && cmd.ambiguityOptions.length > 0) {
    throw ApiError.unprocessable('Please select or add the customer before confirming');
  }

  cmd.confirmedAt = new Date();
  cmd.status = 'confirmed';
  await cmd.save();

  const results = [];
  const domainEvents = [];

  for (const act of cmd.actions) {
    switch (act.type) {
      case 'CREATE_INVOICE': {
        const inv = await businessService.createInvoice(act);
        results.push({ type: act.type, ok: true, message: `Invoice ${inv.invoiceNumber} created for Rs. ${inv.total}`, data: inv.toJSON() });
        domainEvents.push({
          topic: 'domain.events',
          eventType: 'invoice.created',
          customerPhone: inv.customerPhone,
          data: { invoiceNumber: inv.invoiceNumber, total: inv.total, customerName: inv.customerName, businessName: inv.businessName },
        });
        break;
      }
      case 'RECORD_PAYMENT': {
        const { payment, invoice, isAdvance, advanceAmount } = await businessService.recordPayment(act);
        const detail = invoice
          ? `${invoice.invoiceNumber} is now ${invoice.status}${advanceAmount > 0 ? `, +Rs. ${advanceAmount} advance added to balance` : ''}`
          : 'Added to wallet balance as direct/advance payment';
        results.push({
          type: act.type,
          ok: true,
          message: `Payment +Rs. ${payment.amount} added! (${detail})`,
          data: {
            payment: payment.toJSON(),
            invoice: invoice ? invoice.toJSON() : null,
            isAdvance,
            advanceAmount,
          },
        });
        domainEvents.push({
          topic: 'domain.events',
          eventType: 'payment.recorded',
          customerPhone: payment.customerPhone,
          data: {
            invoiceNumber: payment.invoiceNumber,
            amount: payment.amount,
            status: invoice ? invoice.status : 'advance_credit',
            businessName: payment.businessName,
          },
        });
        break;
      }
      case 'APPLY_DISCOUNT': {
        const inv = await businessService.applyDiscount(act);
        results.push({ type: act.type, ok: true, message: `Discount applied on ${inv.invoiceNumber}. New total: Rs. ${inv.total}`, data: inv.toJSON() });
        domainEvents.push({
          topic: 'domain.events',
          eventType: 'discount.applied',
          customerPhone: inv.customerPhone,
          data: { invoiceNumber: inv.invoiceNumber, discount: inv.discount, total: inv.total, businessName: inv.businessName },
        });
        break;
      }
      case 'UPDATE_STOCK': {
        const prod = await businessService.updateStock(act);
        results.push({ type: act.type, ok: true, message: `Stock updated: ${prod.name} (${prod.stock} ${prod.unit} @ Rs. ${prod.price})`, data: prod.toJSON() });
        domainEvents.push({ topic: 'domain.events', eventType: 'stock.updated', data: prod.toJSON() });
        break;
      }
      case 'CREATE_CUSTOMER': {
        const cust = await businessService.createCustomer(act);
        results.push({ type: act.type, ok: true, message: `Customer ${cust.name} added (${cust.phone})`, data: cust.toJSON() });
        domainEvents.push({ topic: 'domain.events', eventType: 'customer.created', data: cust.toJSON() });
        break;
      }
      case 'SEND_REMINDER': {
        const rem = await businessService.sendReminder(act);
        results.push({ type: act.type, ok: true, message: `Reminder sent to ${rem.customerName} (Rs. ${rem.amountDue} due)`, data: rem.toJSON() });
        domainEvents.push({
          topic: 'domain.events',
          eventType: 'reminder.sent',
          customerPhone: rem.customerPhone,
          data: { customerName: rem.customerName, amountDue: rem.amountDue, businessName: rem.businessName, message: rem.message },
        });
        break;
      }
      case 'SEND_NOTIFICATION': {
        const { notification, customer } = await businessService.sendNotification(act);
        results.push({ type: act.type, ok: true, message: `Notification sent to ${customer.name}: "${act.message}"`, data: notification.toJSON() });
        domainEvents.push({
          topic: 'domain.events',
          eventType: 'notification.sent',
          customerPhone: customer.phone,
          data: { customerName: customer.name, businessName: notification.businessName, message: act.message },
        });
        break;
      }
      case 'RECORD_EXPENSE': {
        const exp = await businessService.recordExpense(act);
        results.push({ type: act.type, ok: true, message: `Paid Rs. ${exp.amount} to ${exp.recipient}`, data: exp.toJSON() });
        domainEvents.push({ topic: 'domain.events', eventType: 'expense.recorded', data: exp.toJSON() });
        break;
      }
      case 'QUERY_TODAY_SALES': {
        const data = await businessService.queryTodaySales();
        results.push({ type: act.type, ok: true, message: `Today's sales: Rs. ${data.todaySales} (${data.count} invoices)`, data });
        break;
      }
      case 'QUERY_PENDING_DUES': {
        const data = await businessService.queryPendingDues();
        results.push({ type: act.type, ok: true, message: `Total pending dues: Rs. ${data.totalDue}`, data });
        break;
      }
      case 'QUERY_BEST_CUSTOMER': {
        const data = await businessService.queryBestCustomer();
        results.push({
          type: act.type,
          ok: true,
          message: data ? `Best customer: ${data.customerName} (Rs. ${data.totalSpent})` : 'No sales yet',
          data,
        });
        break;
      }
      default:
        break;
    }
  }

  cmd.resultSummary = results;
  cmd.status = 'done';
  cmd.executedAt = new Date();
  await cmd.save();

  for (const evt of domainEvents) {
    if (onDomainEvent) await onDomainEvent(tenantId, evt);
  }

  if (emit) {
    emit(tenantId, 'command:status', { id: cmd._id.toString(), status: 'done', command: cmd.toJSON() });
  }

  return { command: cmd, results, domainEvents };
}

async function resolveAmbiguity(cmdId, { actionIndex, customerId, newCustomer }) {
  const cmd = await VoiceCommand.findById(cmdId);
  if (!cmd) throw ApiError.notFound('Voice command not found');
  if (cmd.status !== 'ready_to_confirm') {
    throw ApiError.conflict('INVALID_STATE', 'Command is not waiting for confirmation');
  }

  let selectedCustomer = null;
  if (newCustomer) {
    selectedCustomer = await businessService.createCustomer(newCustomer);
  } else if (customerId) {
    const resolved = await businessService.resolveCustomer({ customerId });
    if (!resolved.found) throw ApiError.notFound('Selected customer not found');
    selectedCustomer = resolved.customer;
  } else {
    throw ApiError.badRequest('Provide either customerId or newCustomer');
  }

  const actions = [...cmd.actions];
  if (actions[actionIndex]) {
    actions[actionIndex] = {
      ...actions[actionIndex],
      customerId: selectedCustomer._id.toString(),
      customerName: selectedCustomer.name,
    };
    actions[actionIndex].summary = summarizeAction(actions[actionIndex]);
  }
  cmd.actions = actions;
  cmd.ambiguityOptions = (cmd.ambiguityOptions || []).filter((o) => o.actionIndex !== actionIndex);
  if (cmd.ambiguityOptions.length === 0) {
    cmd.clarificationMessage = '';
  }
  cmd.markModified('actions');
  cmd.markModified('ambiguityOptions');
  await cmd.save();
  return cmd;
}

async function cancelCommand(cmdId) {
  const cmd = await VoiceCommand.findById(cmdId);
  if (!cmd) throw ApiError.notFound('Voice command not found');
  if (cmd.status === 'done') throw ApiError.conflict('ALREADY_EXECUTED', 'Command already executed');
  cmd.status = 'cancelled';
  await cmd.save();
  return cmd;
}

async function listCommands(limit = 30) {
  const now = new Date();
  await VoiceCommand.updateMany(
    { status: 'ready_to_confirm', expiresAt: mongoose.trusted({ $ne: null, $lt: now }) },
    { $set: { status: 'expired' } }
  );
  return VoiceCommand.find({}).sort({ createdAt: -1 }).limit(Math.min(Number(limit) || 30, 100));
}

module.exports = {
  deleteAudioFile,
  summarizeAction,
  processCommandRecord,
  executeConfirmedCommand,
  resolveAmbiguity,
  cancelCommand,
  listCommands,
};
