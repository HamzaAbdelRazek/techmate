const fs = require('fs');

/**
 * Estrae il testo da un file PDF caricato tramite multer.
 * Gestisce in modo resiliente sia PDF testuali sia PDF scansionati/vuoti senza mai bloccare l'upload.
 */
async function extractTextFromPdf(filePath) {
  try {
    const pdfParseModule = require('pdf-parse');
    const dataBuffer = fs.readFileSync(filePath);

    let extractedText = '';
    let pages = 0;

    // Compatibilità sia con pdf-parse v1 (funzione) sia eventuali wrapper ESM/v2
    if (typeof pdfParseModule === 'function') {
      const result = await pdfParseModule(dataBuffer);
      extractedText = result?.text || '';
      pages = result?.numpages || 0;
    } else if (typeof pdfParseModule?.default === 'function') {
      const result = await pdfParseModule.default(dataBuffer);
      extractedText = result?.text || '';
      pages = result?.numpages || 0;
    } else if (typeof pdfParseModule?.PDFParse === 'function') {
      const parser = new pdfParseModule.PDFParse({ data: dataBuffer });
      const result = await parser.getText();
      extractedText = result?.text || '';
      pages = result?.total || 0;
    }

    const cleaned = String(extractedText)
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return {
      text: cleaned,
      pages,
      extracted: cleaned.length > 0,
      warning:
        cleaned.length === 0
          ? 'Il PDF non contiene testo selezionabile (potrebbe essere una scansione). Puoi incollare o integrare il testo manualmente.'
          : null,
    };
  } catch (err) {
    return {
      text: '',
      pages: 0,
      extracted: false,
      warning: `Impossibile estrarre testo automaticamente dal PDF (${err.message}). Il file è comunque stato salvato.`,
    };
  }
}

module.exports = {
  extractTextFromPdf,
};
