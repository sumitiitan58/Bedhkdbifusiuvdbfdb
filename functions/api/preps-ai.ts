// Cloudflare Pages Function: POST /api/preps-ai
// Multimodal Vision OCR (Primary: Gemini 2.5 Flash Vision -> Failover: Groq Vision qwen/qwen3.8-27b)
// Protected by Cloudflare Turnstile + IP Rate Limiter (10 req / 60s)

interface Env {
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const ipHits = new Map<string, number[]>();

function withinRateLimit(ip: string): boolean {
  const now = Date.now();
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 10) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return true;
}

function normalizeOcrSolution(raw: Record<string, unknown>) {
  const extractedQuestion = String(raw.extractedQuestion || raw.questionText || 'Scanned Question');
  const examTipHinglish = String(
    raw.examTipHinglish || raw.examShortcut || 'Units aur sign convention double-check karein.'
  );
  const commonMistake = String(
    raw.commonMistake || raw.commonTrap || 'Formula substitution mein units miss mat karein.'
  );
  return {
    subject: String(raw.subject || 'Physics'),
    chapter: String(raw.chapter || 'Concept Practice'),
    topic: String(raw.topic || raw.chapter || 'Core Concept'),
    difficulty: String(raw.difficulty || 'Moderate'),
    extractedQuestion,
    questionText: extractedQuestion,
    diagramDescription: String(raw.diagramDescription || ''),
    givenData: Array.isArray(raw.givenData) ? raw.givenData.map(String) : [],
    formulasUsed: Array.isArray(raw.formulasUsed) ? raw.formulasUsed.map(String) : [],
    steps: Array.isArray(raw.steps) ? raw.steps.map(String) : [],
    finalAnswer: String(raw.finalAnswer || 'See final step above.'),
    examTipHinglish,
    examShortcut: examTipHinglish,
    commonMistake,
    commonTrap: commonMistake,
  };
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const ip = request.headers.get('CF-Connecting-IP') ?? 'edge';
  if (!withinRateLimit(ip)) {
    return Response.json(
      { ok: false, error: 'Rate limit exceeded (10 requests / 60 seconds). Please wait a moment.' },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (env.TURNSTILE_SECRET_KEY) {
    const token = typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';
    if (token) {
      const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: token,
          remoteip: ip,
        }),
      });
      const verdict = (await verify.json()) as { success?: boolean };
      if (!verdict.success) {
        return Response.json({ ok: false, error: 'Turnstile verification failed.' }, { status: 403 });
      }
    }
  }

  if (body.mode === 'pdf-crop-extract') {
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/webp';
    const sampleText = typeof body.sampleText === 'string' ? body.sampleText.slice(0, 8000).trim() : '';
    const pageNumber = Number(body.pageNumber ?? 1) || 1;

    if (!imageBase64 && !sampleText) {
      return Response.json(
        { ok: false, error: 'Page image or sample text is required for PDF extraction.' },
        { status: 400 }
      );
    }
    if (imageBase64.length > 950_000) {
      return Response.json(
        { ok: false, error: 'Compressed page image (<700KB WebP/JPEG) is required.' },
        { status: 400 }
      );
    }

    const extractInstruction = [
      `You are a precision Indian JEE/NEET question-bank PDF parser for Prepskm (page ${pageNumber}).`,
      imageBase64
        ? 'Inspect the full page image and detect EVERY rectangular question card (ignoring page headers, banners, and footers).'
        : 'Inspect the provided sample questions text and infer the exact Chapter Name, Subject, and Exam.',
      'Return ONLY strict JSON matching this exact schema:',
      '{"chapterName":"string","subject":"Physics|Chemistry|Mathematics|Biology","exam":"string","questions":[{"qId":"Q001","topic":"string","difficulty":"EASY|MEDIUM|HARD","answer":"A|B|C|D|integer","bbox":[ymin,xmin,ymax,xmax]}]}',
      'Coordinates in bbox must be integers in 0-1000 normalized page space [ymin, xmin, ymax, xmax].',
      sampleText ? `Extracted page/sample text:\n${sampleText}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (env.GEMINI_API_KEY) {
      const parts: Array<{ inline_data: { mime_type: string; data: string } } | { text: string }> = [];
      if (imageBase64) parts.push({ inline_data: { mime_type: mimeType, data: imageBase64 } });
      parts.push({ text: extractInstruction });

      const geminiResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                properties: {
                  chapterName: { type: 'STRING' },
                  subject: { type: 'STRING' },
                  exam: { type: 'STRING' },
                  questions: {
                    type: 'ARRAY',
                    items: {
                      type: 'OBJECT',
                      properties: {
                        qId: { type: 'STRING' },
                        topic: { type: 'STRING' },
                        difficulty: { type: 'STRING' },
                        answer: { type: 'STRING' },
                        bbox: { type: 'ARRAY', items: { type: 'INTEGER' } },
                      },
                      required: ['qId', 'topic', 'difficulty', 'answer'],
                    },
                  },
                },
                required: ['chapterName', 'subject', 'exam', 'questions'],
              },
            },
          }),
        }
      );
      if (geminiResp.ok) {
        const gData = (await geminiResp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = gData.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
        try {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          return Response.json({ ok: true, provider: 'gemini-2.5-flash', extraction: parsed });
        } catch {
          // failover to Groq
        }
      }
    }

    if (env.GROQ_API_KEY) {
      const userContent = imageBase64
        ? [
            { type: 'text', text: extractInstruction },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ]
        : extractInstruction;
      const groqResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'qwen/qwen3.8-27b',
          reasoning_effort: 'low',
          reasoning_format: 'hidden',
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: userContent }],
        }),
      });
      if (groqResp.ok) {
        const data = (await groqResp.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = data.choices?.[0]?.message?.content ?? '{}';
        try {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          return Response.json({ ok: true, provider: 'groq-vision', extraction: parsed });
        } catch {
          // fall through
        }
      }
    }

    return Response.json({ ok: false, error: 'AI Vision keys not configured.' }, { status: 503 });
  }

  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/webp';
  const examTrack = String(body.examTrack ?? 'JEE / NEET / Boards').slice(0, 80);
  const promptText = String(
    body.message ?? 'Solve this question step by step in simple Hinglish with KaTeX math.'
  ).slice(0, 400);

  if (!imageBase64 || imageBase64.length > 650_000) {
    return Response.json(
      { ok: false, error: 'Compressed image (<400KB WebP/JPEG) is required for OCR.' },
      { status: 400 }
    );
  }

  const instruction = [
    `You are Preps AI Vision Tutor for Indian ${examTrack} students (JEE, NEET, CBSE, Bihar Board BSEB).`,
    `Student note: ${promptText}`,
    'Read printed or handwritten text and any diagram accurately. Write Hinglish explanations with clean LaTeX math wrapped in $...$.',
    'Return ONLY valid JSON matching this exact schema:',
    '{"subject":"Physics|Chemistry|Mathematics|Biology","chapter":"string","topic":"string","difficulty":"Easy|Moderate|Hard","extractedQuestion":"string","diagramDescription":"string","givenData":["string"],"formulasUsed":["$...$"],"steps":["Step 1..."],"finalAnswer":"string","examTipHinglish":"string","commonMistake":"string"}',
  ].join('\n');

  if (env.GEMINI_API_KEY) {
    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
                { text: instruction },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                subject: { type: 'STRING' },
                chapter: { type: 'STRING' },
                topic: { type: 'STRING' },
                difficulty: { type: 'STRING' },
                extractedQuestion: { type: 'STRING' },
                diagramDescription: { type: 'STRING' },
                givenData: { type: 'ARRAY', items: { type: 'STRING' } },
                formulasUsed: { type: 'ARRAY', items: { type: 'STRING' } },
                steps: { type: 'ARRAY', items: { type: 'STRING' } },
                finalAnswer: { type: 'STRING' },
                examTipHinglish: { type: 'STRING' },
                commonMistake: { type: 'STRING' },
              },
              required: ['subject', 'chapter', 'extractedQuestion', 'steps', 'finalAnswer'],
            },
          },
        }),
      }
    );
    if (geminiResp.ok) {
      const gData = (await geminiResp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = gData.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        return Response.json({
          ok: true,
          provider: 'gemini-2.5-flash',
          solution: normalizeOcrSolution(parsed),
        });
      } catch {
        // failover to Groq Vision
      }
    }
  }

  if (env.GROQ_API_KEY) {
    const groqResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'qwen/qwen3.8-27b',
        reasoning_effort: 'low',
        reasoning_format: 'hidden',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: instruction },
              { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
            ],
          },
        ],
      }),
    });
    if (groqResp.ok) {
      const data = (await groqResp.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = data.choices?.[0]?.message?.content ?? '{}';
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        return Response.json({
          ok: true,
          provider: 'groq-vision',
          solution: normalizeOcrSolution(parsed),
        });
      } catch {
        // fall through
      }
    }
  }

  return Response.json({ ok: false, error: 'AI Vision keys not configured.' }, { status: 503 });
}
