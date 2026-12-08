export const examplePayload = {
  widget: {
    title: 'Morning commute',
    card: { items: ['08:12 train to Central', '4-minute delay'] },
    expanded: { items: ['08:16 estimated departure', 'Platform 2', '08:38 arrival at Central'] },
  },
  notification: { id: 'commute-2026-12-08', title: 'Train delayed', description: 'Departure is now expected at 08:16.' },
};

export function agentPrompt(origin, token, instructions) {
  const headers = [
    `POST ${origin}/v1/publish`,
    `Authorization: Bearer ${token}`,
    'Content-Type: application/json',
  ].join('\n');
  return [instructions, headers, JSON.stringify(examplePayload, null, 2)].filter(Boolean).join('\n\n');
}
