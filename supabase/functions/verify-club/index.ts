//@ts-nocheck
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5';

const CLERK_ISSUER = 'https://advanced-penguin-9266.clerk.accounts.dev';
const JWKS = createRemoteJWKSet(new URL(`${CLERK_ISSUER}/.well-known/jwks.json`));

// Model can be changed without redeploying: supabase secrets set GEMINI_MODEL=...
const DEFAULT_MODEL = 'gemini-3.8-flash';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

// Verify the Clerk token's signature and issuer, then return the user id ("sub")
async function userIdFromToken(authHeader: string): Promise<string | null> {
  try {
    const token = authHeader.replace('Bearer ', '').trim();
    if (!token) return null;
    const { payload } = await jwtVerify(token, JWKS, { issuer: CLERK_ISSUER });
    return payload.sub ?? null;
  } catch (e) {
    console.warn('JWT verification failed:', String(e));
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const userId = await userIdFromToken(req.headers.get('Authorization') ?? '');
    if (!userId) return json({ error: 'Not signed in' }, 401);

    const { name, description, university_id, facebook_url, instagram_url } = await req.json();
    const universityId = Number(university_id);

    if (
      typeof name !== 'string' || name.trim().length < 3 ||
      typeof description !== 'string' || description.trim().length < 10 ||
      !Number.isSafeInteger(universityId) || universityId <= 0
    ) {
      return json({ status: 'invalid', message: 'A valid university, club name (at least 3 characters) and description (at least 10 characters) are required.' }, 400);
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Validate the selected university on the server. The client selection
    // alone is not trusted because requests can be sent outside the app.
    const { data: uni, error: universityError } = await admin
      .from('universities')
      .select('id, name')
      .eq('id', universityId)
      .maybeSingle();

    if (universityError) {
      console.error('University lookup failed:', universityError.message);
      return json({ error: 'Could not validate the selected university.' }, 500);
    }

    if (!uni) {
      return json({ status: 'invalid', message: 'Please select a valid university.' }, 400);
    }

    // 0. This user already has a live club? Don't create a second one.
    const { data: mine } = await admin.from('clubs').select('id, status').eq('owner_id', userId);
    if (mine?.some((c) => c.status === 'approved' || c.status === 'pending')) {
      return json({ status: 'duplicate', message: 'You already have a club registered.' });
    }

    // 1. Duplicate check (same name, same university), ignoring rejected ones
    const { data: existing } = await admin
      .from('clubs')
      .select('id')
      .eq('university_id', universityId)
      .neq('status', 'rejected')
      .ilike('name', name.trim().replace(/[%_]/g, '\\$&'))
      .limit(1);
    if (existing && existing.length > 0) {
      return json({ status: 'duplicate', message: 'A club with this name is already registered at this university.' });
    }

    // 2. AI check with Google Search grounding (Gemini)
    const prompt = `Check whether this student club is real.
Club name: ${name}
University: ${uni?.name ?? 'unknown'}
Description: ${description}
Facebook: ${facebook_url ?? 'not provided'}
Instagram: ${instagram_url ?? 'not provided'}

Search the web. Reply with ONLY a JSON object, no other text:
{"verdict": "real" | "unsure" | "fake", "reasoning": "one or two short sentences"}
Use "real" only if you find evidence the club exists. Use "unsure" if there is little or no evidence either way. Use "fake" only if the details are clearly false or spam.`;

    const apiKey = (Deno.env.get('GEMINI_API_KEY') ?? '').trim();
    if (!apiKey) return json({ error: 'GEMINI_API_KEY secret is not set' }, 500);
    const model = (Deno.env.get('GEMINI_MODEL') ?? DEFAULT_MODEL).trim();

    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
        }),
      },
    );

    // If the AI is unavailable (quota, outage...), don't fail: save as "pending" for manual review
    let text = '';
    if (!aiRes.ok) {
      console.warn('AI request failed:', await aiRes.text());
    } else {
      const ai = await aiRes.json();
      text = (ai.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
    }
    const match = text.match(/\{[\s\S]*\}/);
    let verdict = 'unsure';
    let reasoning = 'Automatic check unavailable. Waiting for manual review.';
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (['real', 'unsure', 'fake'].includes(parsed.verdict)) verdict = parsed.verdict;
        reasoning = parsed.reasoning ?? reasoning;
      } catch {}
    }

    const status = verdict === 'real' ? 'approved' : verdict === 'fake' ? 'rejected' : 'pending';

    // 3. Remove this owner's old rejected attempts so only the latest one remains
    await admin.from('clubs').delete().eq('owner_id', userId).eq('status', 'rejected');

    // 4. Save the club (also when rejected, so the app can show why)
    const { error: insertError } = await admin.from('clubs').insert({
      name: name.trim(),
      description: description.trim(),
      university_id: universityId,
      facebook_url: facebook_url ?? null,
      instagram_url: instagram_url ?? null,
      status,
      ai_reasoning: reasoning,
      owner_id: userId,
    });
    if (insertError) return json({ error: insertError.message }, 500);

    const messages: Record<string, string> = {
      approved: 'Your club is verified!',
      pending: 'Your club is under review.',
      rejected: `We could not verify this club. ${reasoning}`,
    };
    return json({ status, message: messages[status] });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});