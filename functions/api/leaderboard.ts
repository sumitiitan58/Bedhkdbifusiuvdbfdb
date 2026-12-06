// Cloudflare Pages Function: GET /api/leaderboard
// 60s Cloudflare Edge Cache + 10 pre-aggregated board keys (Overall|JEE|NEET|BSEB|CBSE x weekly|all_time) + IST Monday 00:00 reset

function nextIstMondayIso(): string {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(Date.now() + istOffsetMs);
  const day = istNow.getUTCDay();
  const daysUntilMon = day === 1 ? 7 : (8 - day) % 7;
  const nextMonIst = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate() + daysUntilMon,
    0,
    0,
    0
  );
  return new Date(nextMonIst - istOffsetMs).toISOString();
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url);
  const rawTrack = (url.searchParams.get('track') || 'Overall').trim();
  const trackMap: Record<string, 'Overall' | 'JEE' | 'NEET' | 'BSEB' | 'CBSE'> = {
    overall: 'Overall',
    jee: 'JEE',
    neet: 'NEET',
    bseb: 'BSEB',
    cbse: 'CBSE',
  };
  const track = trackMap[rawTrack.toLowerCase()] ?? 'Overall';
  const period = url.searchParams.get('period') === 'all_time' ? 'all_time' : 'weekly';
  const boardId = `${track.toLowerCase()}_${period}`;

  return new Response(
    JSON.stringify({
      boardId,
      track,
      period,
      updatedAtIso: new Date().toISOString(),
      nextWeeklyResetIst: nextIstMondayIso(),
      entries: [],
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
    }
  );
}
