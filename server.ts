import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_FURNITURE_TYPES = [
  'bed',
  'sofa',
  'wardrobe',
  'table',
  'chair',
  'tv',
  'pc_desk',
  'gaming_chair',
  'rug',
  'lamp',
  'shelf',
  'plant',
] as const;

const ALLOWED_FLOOR_TYPES = [
  'oak',
  'herringbone',
  'walnut',
  'concrete',
  'marble',
  'tile',
  'tatami',
] as const;

const ALLOWED_WALL_TEXTURES = ['plaster', 'wallpaper', 'brick', 'limewash'] as const;

const ALLOWED_LIGHTING_MODES = ['day', 'warm', 'evening', 'studio'] as const;

const ROOM_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short Russian title for the proposed room concept.',
    },
    summary: {
      type: 'string',
      description: 'Concise Russian explanation (2-3 sentences) of the design choices, palette, and layout logic.',
    },
    styleName: {
      type: 'string',
      description: 'Style label such as Modern, Minimalism, Scandinavian, Loft, Classic, Luxury, Gaming Room, Japanese, or Industrial.',
    },
    wallColor: {
      type: 'string',
      description: 'Hex color for interior walls (e.g. #F5F2EC).',
    },
    wallTexture: {
      type: 'string',
      enum: [...ALLOWED_WALL_TEXTURES],
      description: 'Surface texture for the walls.',
    },
    floorColor: {
      type: 'string',
      description: 'Hex color tint for the floor (e.g. #C7AE8D).',
    },
    floorType: {
      type: 'string',
      enum: [...ALLOWED_FLOOR_TYPES],
      description: 'Floor material pattern.',
    },
    lightingMode: {
      type: 'string',
      enum: [...ALLOWED_LIGHTING_MODES],
      description: 'Overall room lighting preset.',
    },
    ceilingLightColor: {
      type: 'string',
      description: 'Hex color for the main ceiling light.',
    },
    ledEnabled: {
      type: 'boolean',
      description: 'Whether indirect LED cove lighting strip should be enabled.',
    },
    ledColor: {
      type: 'string',
      description: 'Hex color for the LED strip when enabled.',
    },
    items: {
      type: 'array',
      description: 'Recommended furniture objects placed inside the room bounds centered at (0,0). Keep realistic clearances and avoid overlaps.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [...ALLOWED_FURNITURE_TYPES],
          },
          x: {
            type: 'number',
            description: 'X position in meters relative to room center.',
          },
          z: {
            type: 'number',
            description: 'Z position in meters relative to room center.',
          },
          rotationY: {
            type: 'number',
            description: 'Rotation around Y axis in degrees (0, 90, 180, 270, etc.).',
          },
          color: {
            type: 'string',
            description: 'Hex primary color for this furniture piece.',
          },
          scale: {
            type: 'number',
            description: 'Uniform scale factor between 0.8 and 1.3.',
          },
          note: {
            type: 'string',
            description: 'Optional short Russian note describing why this item fits.',
          },
        },
        required: ['type', 'x', 'z', 'rotationY', 'color'],
      },
    },
  },
  required: [
    'title',
    'summary',
    'styleName',
    'wallColor',
    'wallTexture',
    'floorColor',
    'floorType',
    'lightingMode',
    'ceilingLightColor',
    'ledEnabled',
    'ledColor',
    'items',
  ],
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseDataUrlImage(dataUrl: unknown): { mimeType: string; data: string } | null {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return null;
  }
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const data = match[2];
  // Guard payload size (~6MB base64)
  if (data.length > 8_000_000) {
    return null;
  }
  return { mimeType, data };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/ai-status', (_req, res) => {
    const client = getGeminiClient();
    res.json({
      configured: Boolean(client),
      provider: 'server',
      model: 'gemini-helium',
    });
  });

  app.post('/api/ai-design', async (req, res) => {
    try {
      const client = getGeminiClient();
      if (!client) {
        res.status(503).json({
          error: 'API_KEY_NOT_CONFIGURED',
          message:
            'Ключ GEMINI_API_KEY не задан на сервере. Добавьте его в настройках Secrets или используйте ручной режим редактирования и готовые пресеты стилей.',
        });
        return;
      }

      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const room = req.body?.room ?? {};
      const width = Number.isFinite(Number(room.width)) ? Math.max(2.5, Math.min(12, Number(room.width))) : 5.4;
      const length = Number.isFinite(Number(room.length)) ? Math.max(2.5, Math.min(12, Number(room.length))) : 4.4;
      const shape = room.shape === 'l-shape' ? 'l-shape' : 'rectangular';
      const cutWidth = Number.isFinite(Number(room.cutWidth)) ? Number(room.cutWidth) : width * 0.42;
      const cutLength = Number.isFinite(Number(room.cutLength)) ? Number(room.cutLength) : length * 0.42;

      const parsedImage = req.body?.image ? parseDataUrlImage(req.body.image) : null;
      if (req.body?.image && !parsedImage) {
        res.status(400).json({
          error: 'INVALID_IMAGE',
          message: 'Поддерживаются изображения PNG, JPEG или WebP размером до 6 МБ.',
        });
        return;
      }

      if (!prompt && !parsedImage) {
        res.status(400).json({
          error: 'EMPTY_PROMPT',
          message: 'Введите описание желаемого интерьера или загрузите фото комнаты.',
        });
        return;
      }

      const halfW = (width / 2).toFixed(2);
      const halfL = (length / 2).toFixed(2);
      const lShapeNote =
        shape === 'l-shape'
          ? `Это L-образная комната: вырезан передний-правый угол (x > ${(width / 2 - cutWidth).toFixed(2)} и z > ${(length / 2 - cutLength).toFixed(2)}). НЕ размещай мебель в этой вырезанной зоне.`
          : 'Это прямоугольная комната.';

      const systemInstruction = `Ты — ведущий архитектор и 3D-дизайнер интерьеров студии ROOMIFY.
Твоя задача: составить реалистичный, гармоничный и функциональный план комнаты в формате строгого JSON по схеме.
Отвечай на русском языке (title, summary, note).
Координатная система комнаты: центр пола в (0, 0).
- Ось X: от -${halfW} м (левая стена) до +${halfW} м (правая стена).
- Ось Z: от -${halfL} м (задняя стена) до +${halfL} м (передняя сторона).
- ${lShapeNote}
Правила расстановки:
1. Оставляй минимум 0.25 м запаса от стен (для крупных объектов типа кровати/шкафа — спинкой почти вплотную к стене).
2. Не допускай пересечения предметов (кроме ковра 'rug', который лежит на полу под диваном, столом или кроватью).
3. Подбирай refined, архитектурную цветовую палитру (никаких кислотных цветов; даже для Gaming Room делай сбалансированные акценты).
4. Ориентация rotationY: 0 — фасад смотрит на +Z (к зрителю), 180 — к задней стене, 90 — на +X, -90 — на -X.
5. Используй только разрешённые типы: ${ALLOWED_FURNITURE_TYPES.join(', ')}.
6. Подбери 5–10 предметов мебели и декора, точно соответствующих запросу пользователя (и фото, если оно прикреплено).`;

      const textPrompt = prompt
        ? `Запрос пользователя: ${prompt}\nПараметры комнаты: ${width}×${length} м, форма: ${shape}.`
        : `Проанализируй прикреплённое фото комнаты и предложи обновлённый дизайнерский план интерьера с палитрой, отделкой пола/стен, освещением и расстановкой мебели для комнаты ${width}×${length} м (форма: ${shape}).`;

      const interactionInput = parsedImage
        ? [
            {
              type: 'image' as const,
              mime_type: parsedImage.mimeType,
              data: parsedImage.data,
            },
            {
              type: 'text' as const,
              text: textPrompt,
            },
          ]
        : textPrompt;

      const interaction = await client.interactions.create({
        model: 'gemini-helium',
        input: interactionInput,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ROOM_PLAN_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'EMPTY_AI_RESPONSE',
          message: 'Модель вернула пустой ответ. Попробуйте переформулировать запрос.',
        });
        return;
      }

      const plan = JSON.parse(rawText);
      res.json({
        source: 'gemini',
        model: 'gemini-helium',
        usedImage: Boolean(parsedImage),
        plan,
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' && errObj.status >= 400 ? errObj.status : 500;
      const message =
        errObj?.message || 'Ошибка при обращении к AI-сервису. Проверьте подключение и повторите попытку.';
      console.error('AI design endpoint error:', error);
      res.status(status).json({
        error: 'AI_REQUEST_FAILED',
        message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ROOMIFY server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ROOMIFY server:', err);
  process.exit(1);
});
