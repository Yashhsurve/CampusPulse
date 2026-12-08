/**
 * Client-side wrapper for the shared /api/ai serverless endpoint.
 * Includes a deterministic client-side fallback if /api/ai is unreachable
 * (e.g., when previewed on a purely static server without serverless functions).
 */

function localClientFallback(task, payload) {
  if (task === 'grievance_triage') {
    const text = `${payload.title || ''} ${payload.description || ''} ${payload.location || ''}`.toLowerCase();
    let category = 'General Admin';
    if (/(spark|short circuit|wire|shock|power|outage|fire|smoke|fan|light|ac\b)/.test(text)) {
      category = 'Electrical & Safety';
    } else if (/(water|leak|pipe|tap|cooler|flush|drain|washroom|bathroom)/.test(text)) {
      category = 'Water & Plumbing';
    } else if (/(wifi|wi-fi|internet|lan|router|network|portal)/.test(text)) {
      category = 'IT & Wi-Fi';
    } else if (/(mess|food|canteen|hygiene|breakfast|lunch|dinner|roti|stale)/.test(text)) {
      category = 'Mess & Food';
    } else if (/(lab|equipment|library|exam|classroom|attendance)/.test(text)) {
      category = 'Academic & Labs';
    } else if (/(security|guard|gate|theft|ragging|harass|cctv|dark)/.test(text)) {
      category = 'Campus Security';
    } else if (/(hostel|room|mattress|cleaning|garbage|pest|warden)/.test(text)) {
      category = 'Hostel & Housekeeping';
    }

    let urgency = 2;
    if (/(fire|smoke|shock|spark|harass|ragging|intruder|burst|emergency|blackout)/.test(text)) {
      urgency = 5;
    } else if (/(broken|no electricity|spoiled|unsafe|urgent|overflow)/.test(text)) {
      urgency = 4;
    } else if (/(slow|flicker|delay|dirty|smell|intermittent|not working)/.test(text)) {
      urgency = 3;
    }

    const sentiment = urgency >= 4 ? 'Urgent' : /(days|again|still|frustrat)/.test(text) ? 'Frustrated' : 'Neutral';
    return {
      category,
      urgency,
      sentiment,
      reason: `Rule-based classification: ${category} (urgency ${urgency}/5).`,
      source: 'fallback'
    };
  }

  if (task === 'study_tip') {
    return {
      explanation: 'Prioritize exams within 7 days and allocate extra revision blocks to high-difficulty topics.',
      source: 'fallback'
    };
  }

  if (task === 'analytics_summary') {
    return {
      explanation: 'Address breached high-priority tickets and recurring location hotspots to raise campus health.',
      source: 'fallback'
    };
  }

  return {
    inScope: true,
    answer: 'Answering directly from verified local campus records.',
    source: 'fallback'
  };
}

export async function callSharedAi(task, payload) {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, payload })
    });

    if (!res.ok) {
      return localClientFallback(task, payload);
    }

    const data = await res.json();
    if (!data || typeof data !== 'object') {
      return localClientFallback(task, payload);
    }
    return data;
  } catch {
    return localClientFallback(task, payload);
  }
}

export async function checkApiHealth() {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, aiMode: 'fallback' };
    return await res.json();
  } catch {
    return { ok: false, aiMode: 'fallback' };
  }
}
