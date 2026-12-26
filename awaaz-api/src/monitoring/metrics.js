// src/monitoring/metrics.js - Prometheus metrics & bounded route labels (Lab 15)
const client = require('prom-client');

client.collectDefaultMetrics();

const httpDuration = new client.Histogram({
  name: 'awaaz_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
});

const inFlight = new client.Gauge({
  name: 'awaaz_http_requests_in_flight',
  help: 'Current active HTTP requests',
});

const cacheOps = new client.Counter({
  name: 'awaaz_cache_operations_total',
  help: 'Redis cache lookups by result',
  labelNames: ['result'],
});

const voiceCommandsTotal = new client.Counter({
  name: 'awaaz_voice_commands_total',
  help: 'Voice commands processed by status',
  labelNames: ['status'],
});

function metricsMiddleware(req, res, next) {
  const stop = httpDuration.startTimer();
  inFlight.inc();
  res.on('close', () => {
    inFlight.dec();
    const route = req.route ? `${req.baseUrl}${req.route.path}` : 'unmatched';
    stop({ method: req.method, route, status: res.statusCode });
  });
  next();
}

async function metricsHandler(_req, res) {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
}

module.exports = { metricsMiddleware, metricsHandler, cacheOps, voiceCommandsTotal };
