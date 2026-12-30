// Writes the invented 12-step bakery workflow in tests/fixtures. Run: node scripts/make-fixture.ts
import { writeFileSync } from 'node:fs';
import { step, workflow } from '../tests/helpers.ts';

const google = { googleSheetsOAuth2Api: { id: 'a1', name: 'Bakery Google' } };
const orders = workflow(
  [
    step('Every morning', 'scheduleTrigger', { typeVersion: 1.3, parameters: { rule: { interval: [{ triggerAtHour: 7 }] } } }),
    step('Cake orders', 'googleSheets', { typeVersion: 4.7, parameters: {}, credentials: google }),
    step('Only for today', 'filter', { typeVersion: 2.2, parameters: { conditions: { string: [{ value1: '={{ $json.day }}', value2: '={{ $today }}' }] } } }),
    step('One order at a time', 'splitInBatches', { typeVersion: 3 }),
    step('Write the baker note', '@agent', { typeVersion: 3.1, parameters: { text: 'Write a short, kind note for the baker.' } }),
    step('Writing model', '@lmChatOpenAi', { typeVersion: 1.3, credentials: { openAiApi: { id: 'a2', name: 'Bakery OpenAI' } } }),
    step('Check allergens', 'httpRequest', { typeVersion: 4.3, onError: 'continueErrorOutput', parameters: { url: 'https://api.allergens.example/v1/check?cake=plum', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth' }, credentials: { httpHeaderAuth: { id: 'a3', name: 'Allergen service' } } }),
    step('Any nuts?', 'if', { typeVersion: 2.3 }),
    step('Warn the kitchen', 'slack', { typeVersion: 2.4, parameters: { select: 'channel' }, credentials: { slackApi: { id: 'a4', name: 'Bakery Slack' } } }),
    step('Mark as baking', 'googleSheets', { typeVersion: 4.7, parameters: { operation: 'update' }, credentials: google }),
    step('Tell the customer', 'gmail', { typeVersion: 2.2, onError: 'continueRegularOutput', credentials: { gmailOAuth2: { id: 'a5', name: 'orders@sunnybakery.example' } } }),
    step('Ask Sara to look', 'telegram', { typeVersion: 1.2, credentials: { telegramApi: { id: 'a6', name: 'Bakery Telegram bot' } } }),
    step('Day is ready', 'emailSend', { typeVersion: 2.1, credentials: { smtp: { id: 'a7', name: 'Bakery mail server' } } }),
    step('Old text message', 'twilio', { disabled: true }),
    step('Note', 'stickyNote', { parameters: { content: 'Ask Sara before changing the time.' } }),
  ],
  [
    ['Every morning', 'Cake orders'], ['Cake orders', 'Only for today'], ['Only for today', 'One order at a time'],
    ['One order at a time', 'Day is ready', 0], ['One order at a time', 'Write the baker note', 1],
    ['Writing model', 'Write the baker note', 0, 'ai_languageModel'],
    ['Write the baker note', 'Check allergens'], ['Check allergens', 'Any nuts?', 0], ['Check allergens', 'Ask Sara to look', 1],
    ['Any nuts?', 'Warn the kitchen', 0], ['Any nuts?', 'Mark as baking', 1], ['Warn the kitchen', 'Mark as baking'],
    ['Mark as baking', 'Tell the customer'], ['Tell the customer', 'One order at a time'], ['Ask Sara to look', 'One order at a time'],
  ],
  { name: 'Morning cake orders' },
);
// Laid out in rows, so the picture in n8n is readable after an import.
(orders.nodes as { position: number[]; type: string }[]).forEach((n, i) => (n.position = [(i % 5) * 260, Math.floor(i / 5) * 240]));
writeFileSync(new URL('../tests/fixtures/bakery-orders.json', import.meta.url), `${JSON.stringify(orders, null, 2)}\n`);
