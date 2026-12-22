const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const { QRCODES_DIR } = require('../db/database');

const MANIFEST_PATH = path.join(QRCODES_DIR, '.qr-manifest.json');

function readManifest() {
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    }
  } catch {
    // Fallback silenzioso
  }
  return {};
}

function writeManifest(manifest) {
  try {
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  } catch {
    // Non bloccare l'operazione se il manifest non è scrivibile
  }
}

function resolveBaseUrl(baseUrl) {
  return (baseUrl || process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
}

/**
 * Genera un QR code PNG reale e stampabile per un dispositivo,
 * puntando direttamente alla pagina di diagnosi guidata /diagnosi/:deviceId.
 */
async function generateDeviceQr(deviceId, baseUrl) {
  const frontendUrl = resolveBaseUrl(baseUrl);
  const targetUrl = `${frontendUrl}/diagnosi/${deviceId}`;
  const filename = `device-${deviceId}.png`;
  const filePath = path.join(QRCODES_DIR, filename);

  await QRCode.toFile(filePath, targetUrl, {
    type: 'png',
    width: 360,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  const manifest = readManifest();
  manifest[String(deviceId)] = targetUrl;
  writeManifest(manifest);

  return {
    qrCodePath: `/uploads/qrcodes/${filename}`,
    absolutePath: filePath,
    targetUrl,
  };
}

/**
 * Verifica esistenza e coerenza URL su disco del QR code:
 * se manca o se FRONTEND_URL è cambiato (es. IP LAN per la demo), lo rigenera automaticamente.
 */
async function ensureDeviceQr(device, baseUrl) {
  const filename = `device-${device.id}.png`;
  const absolutePath = path.join(QRCODES_DIR, filename);
  const frontendUrl = resolveBaseUrl(baseUrl);
  const targetUrl = `${frontendUrl}/diagnosi/${device.id}`;

  const manifest = readManifest();
  const recordedUrl = manifest[String(device.id)];

  if (!fs.existsSync(absolutePath) || recordedUrl !== targetUrl) {
    return generateDeviceQr(device.id, frontendUrl);
  }

  return {
    qrCodePath: `/uploads/qrcodes/${filename}`,
    absolutePath,
    targetUrl,
  };
}

/**
 * Rigenera i QR code PNG per un elenco di dispositivi con un nuovo URL base (es. IP LAN fiera).
 */
async function regenerateAllDeviceQrs(deviceIds, baseUrl) {
  const frontendUrl = resolveBaseUrl(baseUrl);
  const generated = [];
  for (const id of deviceIds) {
    const info = await generateDeviceQr(id, frontendUrl);
    generated.push({ device_id: id, ...info });
  }
  return { base_url: frontendUrl, count: generated.length, items: generated };
}

module.exports = {
  generateDeviceQr,
  ensureDeviceQr,
  regenerateAllDeviceQrs,
};
