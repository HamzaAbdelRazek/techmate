/**
 * Hub leggero Server-Sent Events (SSE) per trasmettere in tempo reale gli allarmi IoT/PLC
 * ai client connessi in modalità Aziendale, rispettando rigorosamente l'isolamento organization_id.
 */

const clients = new Set();

function addClient(req, res, organizationId) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const client = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    organizationId: organizationId || null,
    res,
  };

  clients.add(client);

  // Conferma connessione iniziale
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, organization_id: client.organizationId })}\n\n`);

  // Keep-alive periodico per evitare timeout dei proxy/browser
  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

function broadcastAlert(organizationId, alertPayload) {
  const serialized = `event: alert\ndata: ${JSON.stringify(alertPayload)}\n\n`;
  for (const client of clients) {
    // Isolamento: trasmetti solo ai client della stessa organizzazione
    if (!organizationId || client.organizationId === organizationId) {
      try {
        client.res.write(serialized);
      } catch {
        clients.delete(client);
      }
    }
  }
}

function broadcastAlertResolved(organizationId, payload) {
  const serialized = `event: alert_resolved\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    if (!organizationId || client.organizationId === organizationId) {
      try {
        client.res.write(serialized);
      } catch {
        clients.delete(client);
      }
    }
  }
}

module.exports = {
  addClient,
  broadcastAlert,
  broadcastAlertResolved,
};
