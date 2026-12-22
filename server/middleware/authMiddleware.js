const { db } = require('../db/database');
const { verifyToken } = require('../services/authService');

/**
 * Estrae il token Bearer dall'header Authorization (o ?token= per EventSource SSE)
 * e popola req.user leggendo i dati aggiornati da SQLite.
 */
function attachUser(req, _res, next) {
  req.user = null;
  let token = '';

  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.method === 'GET' && typeof req.query?.token === 'string' && req.query.token.trim()) {
    // Necessario per EventSource (SSE), che non consente header Authorization custom nei browser
    token = req.query.token.trim();
  }

  if (!token) return next();

  const payload = verifyToken(token);
  if (!payload?.id) return next();

  const user = db
    .prepare('SELECT id, nome, email, ruolo, organization_id FROM users WHERE id = ?')
    .get(payload.id);

  if (user) {
    req.user = user;
  }
  return next();
}

/**
 * Richiede un utente autenticato (401 se assente).
 */
function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: 'Accesso richiesto: effettua il login per completare questa operazione.',
    });
  }
  return next();
}

/**
 * Controllo RBAC per ruoli autorizzati (es. requireRole('admin') o requireRole('admin', 'esperto')).
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Accesso richiesto: effettua il login per continuare.',
      });
    }
    if (!allowedRoles.includes(req.user.ruolo)) {
      return res.status(403).json({
        error: `Operazione non consentita per il ruolo "${req.user.ruolo}". Ruoli richiesti: ${allowedRoles.join(', ')}.`,
      });
    }
    return next();
  };
}

module.exports = {
  attachUser,
  requireAuth,
  requireRole,
};
