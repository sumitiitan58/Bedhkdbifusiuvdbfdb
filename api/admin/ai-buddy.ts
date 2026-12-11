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
1. Create a folder (nested anywhere):
   { "type": "create_folder", "name": "Physics 2027", "parentPathOrId": "Guess Paper", "description": "Optional short description" }
   - To create a folder at the top level of More, set "parentPathOrId": null.
   - To create nested folders in sequence (e.g. "Formula Book" then "Class 11" inside it), output step 1 creating "Formula Book" and step 2 creating "Class 11" with "parentPathOrId": "Formula Book".
2. Rename a folder or PDF:
   { "type": "rename_node", "targetNameOrId": "Guess Paper", "newName": "JEE 2027 Guess Papers" }
3. Move a folder or PDF into another folder (or root):
   { "type": "move_node", "targetNameOrId": "Physics 2027", "destinationFolderNameOrId": "Guess Paper" }
   - Use null for destinationFolderNameOrId to move to the More root.
4. Delete a folder (and its children) or PDF:
   { "type": "delete_node", "targetNameOrId": "Old Drafts" }
5. Update folder/PDF description:
   { "type": "update_description", "targetNameOrId": "Guess Paper", "description": "Updated description" }
6. Add an external PDF link into a folder:
   { "type": "add_pdf_link", "title": "Physics Paper 1", "fileUrl": "https://...", "parentPathOrId": "Guess Paper", "description": "Optional note" }
7. List or inspect current folders/files:
   { "type": "list_tree", "parentPathOrId": "Guess Paper" }
8. Change site-wide default theme or navigation layout:
   { "type": "set_site_appearance", "themeId": "midnight-slate", "layoutId": "topbar-ribbon" }
   - Valid themeId values: "pure-white", "paper-sepia", "midnight-slate", "amoled-ink", "emerald-desk", "royal-indigo"
   - Valid layoutId values: "topbar-ribbon", "sidebar-focus", "minimal-clean"
9. Undo / Redo previous task:
   { "type": "undo" }
   { "type": "redo" }

Rules:
- Break multi-part instructions into clear ordered steps (one atomic action per step) so Admin sees every single step live.
- If the admin asks to upload a local PDF file from their device, explain in "summary" that they can click the "Upload PDF Here" button inside the target folder (and create the target folder first if they asked for a new folder!).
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
