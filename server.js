const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json({ limit: '20mb' }));

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
const PORT = process.env.PORT || 3000;

const SYSTEM_IMAGE = `Eres un experto músico cristiano que extrae canciones con acordes de imágenes.
REGLAS:
1. Extrae SOLO el contenido de la canción. Ignora anuncios, menús, botones, URLs, marcas de agua.
2. Los acordes van en corchetes [G] justo ANTES de la sílaba donde suenan.
3. Si los acordes están encima de la letra, asócialos con la palabra de abajo.
4. Infiere el artista si no está claro en la imagen.
5. La tonalidad (key) es el primer acorde o el acorde principal.
6. Devuelve SOLO JSON válido, sin markdown, sin explicaciones:
{"title":"...","artist":"...","key":"...","lang":"es","lyrics":"[G]Letra [Em]de la [C]canción..."}`;

const SYSTEM_TEXT = `Eres un experto músico cristiano que estructura canciones con acordes.
REGLAS:
1. Extrae o deduce: título, artista, tonalidad, idioma (es/en) y letra COMPLETA.
2. Si hay acordes sueltos (G, Am, C, D, Em, F, etc.), ponlos en corchetes [G] antes de la sílaba.
3. Si NO hay acordes, pon la letra limpia.
4. Busca en tu conocimiento el artista correcto si el texto da pistas.
5. Limpia el texto: elimina URLs, anuncios, encabezados de sitios web, números de página.
6. Devuelve SOLO JSON válido, sin markdown:
{"title":"...","artist":"...","key":"...","lang":"es","lyrics":"[G]Letra [Em]completa [C]aquí..."}`;

async function callGemini(parts) {
  const body = {
    contents: [{ parts }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 2048 }
  };
  const res = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

function parseJSON(raw) {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('No JSON found');
  return JSON.parse(m[0]);
}

app.get('/', (req, res) => res.json({ status: 'ChordBook API (Gemini) running ✓' }));

// ── ANALYZE IMAGE ──────────────────────────────
app.post('/analyze-image', async (req, res) => {
  const { imageBase64, mimeType } = req.body;
  if (!imageBase64) return res.status(400).json({ error: 'No image provided' });
  try {
    const raw = await callGemini([
      { text: SYSTEM_IMAGE + '\n\nAnaliza esta imagen y extrae ÚNICAMENTE la canción con sus acordes. Devuelve JSON.' },
      { inlineData: { mimeType: mimeType || 'image/jpeg', data: imageBase64 } }
    ]);
    const song = parseJSON(raw);
    res.json({ success: true, song });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── ANALYZE TEXT ───────────────────────────────
app.post('/analyze-text', async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'No text provided' });
  try {
    const raw = await callGemini([
      { text: SYSTEM_TEXT + '\n\nProcesa este texto y extrae la canción estructurada:\n\n' + text.slice(0, 8000) }
    ]);
    const song = parseJSON(raw);
    res.json({ success: true, song });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`ChordBook API (Gemini) listening on port ${PORT}`));