const path = require('path');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

// Carica .env dalla root del progetto (se presente)
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { initDatabase, UPLOADS_DIR } = require('./db/database');
const { seedDatabaseIfEmpty } = require('./db/seed');
const { getAiConfig } = require('./services/aiService');
const { attachUser } = require('./middleware/authMiddleware');

const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const devicesRouter = require('./routes/devices');
const diagnosisRouter = require('./routes/diagnosis');
const solutionsRouter = require('./routes/solutions');
const alertsRouter = require('./routes/alerts');
const dashboardRouter = require('./routes/dashboard');
const messagesRouter = require('./routes/messages');

const app = express();
const PORT = Number(process.env.PORT) || 3001;

// Middleware globali
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(attachUser); // Legge Bearer token se presente e imposta req.user

// File statici locali: PDF datasheet caricati e PNG QR code generati
app.use('/uploads', express.static(UPLOADS_DIR));

// Endpoint di stato
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'TechMate API',
    timestamp: new Date().toISOString(),
    ai: getAiConfig(),
  });
});

// Route REST API
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/devices', devicesRouter);
app.use('/api/diagnosis', diagnosisRouter);
app.use('/api/solutions', solutionsRouter);
app.use('/api', alertsRouter); // Espone POST /api/alert, GET /api/alerts, GET /api/alerts/stream
app.use('/api/dashboard', dashboardRouter);
app.use('/api/messages', messagesRouter);

// Gestione route API inesistenti
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API non trovato.' });
});

// Middleware gestione errori globale (inclusi errori multer)
app.use((err, _req, res, _next) => {
  console.error('[TechMate API Error]', err);
  const status = err.status || (err.name === 'MulterError' ? 400 : 500);
  res.status(status).json({
    error: err.message || 'Errore interno del server.',
  });
});

async function startServer() {
  initDatabase();
  const seedInfo = await seedDatabaseIfEmpty();

  app.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`  TechMate Backend avviato su http://localhost:${PORT}`);
    console.log(`  Motore: ${getAiConfig().modeLabel}`);
    console.log(
      seedInfo.seeded
        ? `  Database inizializzato con ${seedInfo.devicesCount} dispositivi (catalogo + azienda) e QR code.`
        : `  Database SQLite esistente caricato correttamente.`
    );
    console.log(`==================================================\n`);
  });
}

startServer().catch((err) => {
  console.error('Errore critico avvio server TechMate:', err);
  process.exit(1);
});
