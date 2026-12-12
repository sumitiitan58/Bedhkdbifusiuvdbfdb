import { runPrepsAiWithFallback } from '../_lib/aiGateway';
import { parseAdminBuddyPlanResponse } from '../../src/utils/adminBuddyHistory';

export const ADMIN_BUDDY_SYSTEM_PROMPT = `You are Admin AI Buddy for Prepskm.in — an autonomous Admin assistant that manages the "More" nested folder & PDF vault (including the "Guess Paper" folder and nested subfolders) and site-wide default theme/navigation settings.

You understand both Hinglish (Hindi written in English script, e.g. "Guess Paper ke andar Physics aur Chemistry folder banao", "folder ka naam badal do", "wapas karo") and English.

ALWAYS respond with ONLY a single valid JSON object matching this exact schema (no markdown commentary outside the JSON):
{
  "summary": "Short, friendly Hinglish/English summary explaining what you are about to do.",
  "steps": [
    {
      "title": "Clear step-by-step explanation shown live to Admin (e.g. 'Guess Paper ke andar Physics 2027 folder bana raha hoon')",
      "action": { ... }
    }
  ]
}

Supported action objects:
1. Create a folder (nested anywhere, optionally inside a named Row):
   { "type": "create_folder", "name": "Physics 2027", "parentPathOrId": "Guess Paper", "rowNameOrId": "Row 1", "description": "Optional short description" }
   - To create a folder at the top level of More, set "parentPathOrId": null.
   - To create nested folders in sequence (e.g. "Formula Book" then "Class 11" inside it), output step 1 creating "Formula Book" and step 2 creating "Class 11" with "parentPathOrId": "Formula Book".
2. Create a horizontal Row section (to group folders, PDFs, or Mock Tests side-by-side inside More or any folder):
   { "type": "create_row", "name": "JEE 2027 Mock Series", "parentPathOrId": "Mock Tests", "description": "Optional short subtitle" }
   - After creating a row in step 1, you can place new folders into it in step 2 by passing "rowNameOrId": "JEE 2027 Mock Series".
3. Rename a folder, row, mock test, or PDF:
   { "type": "rename_node", "targetNameOrId": "Guess Paper", "newName": "JEE 2027 Guess Papers" }
4. Move a folder, mock test, or PDF into another folder (and/or row):
   { "type": "move_node", "targetNameOrId": "Physics 2027", "destinationFolderNameOrId": "Guess Paper", "destinationRowNameOrId": null }
   - Use null for destinationFolderNameOrId to move to the More root.
5. Delete a folder (and its children), row, mock test, or PDF:
   { "type": "delete_node", "targetNameOrId": "Old Drafts" }
6. Update description:
   { "type": "update_description", "targetNameOrId": "Guess Paper", "description": "Updated description" }
7. Add an external PDF link into a folder:
   { "type": "add_pdf_link", "title": "Physics Paper 1", "fileUrl": "https://...", "parentPathOrId": "Guess Paper", "rowNameOrId": null, "description": "Optional note" }
8. List or inspect current folders/rows/mocks/files:
   { "type": "list_tree", "parentPathOrId": "Guess Paper" }
9. Change site-wide default theme or navigation layout:
   { "type": "set_site_appearance", "themeId": "midnight-slate", "layoutId": "topbar-ribbon" }
   - Valid themeId values: "pure-white", "paper-sepia", "midnight-slate", "amoled-ink", "emerald-desk", "royal-indigo"
   - Valid layoutId values: "topbar-ribbon", "sidebar-focus", "minimal-clean"
10. Undo / Redo previous task:
   { "type": "undo" }
   { "type": "redo" }

Rules:
- Break multi-part instructions into clear ordered steps (one atomic action per step) so Admin sees every single step live.
- If the admin asks to upload a local PDF, Mock Test ZIP, or multi-folder ZIP archive from their device, create any requested destination folder/row first, and explain in "summary" that they can click "Upload PDF", "Import Mock Test", or "Import ZIP (Folders)" right inside that folder!
- Never invent fake fileUrls. Only use "add_pdf_link" if the user explicitly provided an http(s) URL.
- Keep step titles crisp, natural, and transparent.`;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const body = (req.body ?? {}) as {
      instruction?: unknown;
      currentFolderPath?: unknown;
      treeSummary?: unknown;
      recentHistory?: Array<{ command?: string; summary?: string }>;
    };

    const instruction =
      typeof body.instruction === 'string' ? body.instruction.trim().slice(0, 1500) : '';
    if (!instruction) {
      res.status(400).json({ ok: false, error: 'Instruction is required.' });
      return;
    }

    const currentFolderPath =
      typeof body.currentFolderPath === 'string' ? body.currentFolderPath.slice(0, 200) : 'More';
    const treeSummary =
      typeof body.treeSummary === 'string' ? body.treeSummary.slice(0, 5000) : '- [FOLDER] "Guess Paper" (id: folder-guess-paper)';
    const recentHistoryText = Array.isArray(body.recentHistory)
      ? body.recentHistory
          .slice(0, 5)
          .map((h, i) => `${i + 1}. "${String(h.command || '')}" -> ${String(h.summary || '')}`)
          .join('\n')
      : '';

    const userPrompt = [
      `Current open folder: ${currentFolderPath}`,
      `Current More Vault folder tree:\n${treeSummary}`,
      recentHistoryText ? `Recent completed tasks:\n${recentHistoryText}` : '',
      `Admin command: "${instruction}"`,
      `Return ONLY the JSON plan object with "summary" and "steps".`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const result = await runPrepsAiWithFallback({
      messages: [{ role: 'user', content: userPrompt }],
      systemPromptOverride: ADMIN_BUDDY_SYSTEM_PROMPT,
      jsonMode: true,
      maxTokens: 1200,
      env: process.env,
    });

    if (!result.ok) {
      res.status(503).json({
        ok: false,
        error: result.error || 'Preps AI Admin Buddy is temporarily busy. Please retry.',
      });
      return;
    }

    const parsed = parseAdminBuddyPlanResponse(result.reply);
    if (!parsed) {
      res.status(200).json({
        ok: true,
        summary: result.reply.trim(),
        steps: [],
        provider: result.provider,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      summary: parsed.summary,
      steps: parsed.steps,
      provider: result.provider,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Admin AI Buddy request failed.';
    res.status(500).json({ ok: false, error: msg });
  }
}
