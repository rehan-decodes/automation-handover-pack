/** Invented steps. Each expected sentence was written by hand from what the step does in n8n, then compared. */
import { describe, expect, test } from 'vitest';
import { line, packOf, step } from './helpers.ts';
import type { Json } from '../src/read.ts';

const said = (type: string, typeVersion: number, parameters: Json = {}) => packOf(line([step('Go', 'manualTrigger'), step('It', type, { typeVersion, parameters })])).steps[0]!.text;
const began = (type: string, typeVersion: number, parameters: Json = {}) => packOf(line([step('Go', type, { typeVersion, parameters }), step('It', 'set', { typeVersion: 3.4 })])).starts;

const cases: [string, number, Json, string][] = [
  // The operation is left out of the file when it is the default one.
  ['gmail', 2.2, { resource: 'label' }, 'reads a list of labels from Gmail.'],
  ['gmail', 2.2, {}, 'sends an email with Gmail.'],
  ['gmail', 2.2, { operation: 'sendAndWait' }, 'asks a person and waits for the answer, using Gmail.'],
  ['gmail', 2.2, { operation: 'addLabels' }, 'adds a label to an email in Gmail.'],
  ['googleSheets', 4.7, {}, 'reads rows from Google Sheets.'],
  ['googleSheets', 4.7, { operation: 'append' }, 'adds a row in Google Sheets.'],
  ['googleSheets', 4.7, { operation: 'appendOrUpdate' }, 'adds or updates a row in Google Sheets.'],
  ['googleSheets', 4.7, { operation: 'clear' }, 'empties cells in Google Sheets.'],
  ['googleSheets', 4.7, { resource: 'spreadsheet' }, 'creates a spreadsheet in Google Sheets.'],
  ['slack', 2.4, {}, 'sends a message with Slack.'],
  ['slack', 2.4, { resource: 'channel', operation: 'create' }, 'creates a channel in Slack.'],
  ['slack', 2.4, { resource: 'reaction' }, 'adds a reaction to a message in Slack.'],
  ['telegram', 1.2, { operation: 'sendPhoto' }, 'sends a picture with Telegram.'],
  ['airtable', 2.1, { operation: 'create' }, 'creates a record in Airtable.'],
  ['notion', 2.2, { resource: 'databasePage', operation: 'getAll' }, 'reads the pages of a database in Notion.'],
  ['hubspot', 2.2, { resource: 'contact' }, 'adds or updates a contact in HubSpot.'],
  ['hubspot', 2.2, { resource: 'deal', operation: 'getAll' }, 'reads a list of deals from HubSpot.'],
  ['stripe', 1, { resource: 'customer', operation: 'create' }, 'creates a customer in Stripe.'],
  ['shopify', 1, { resource: 'order', operation: 'getAll' }, 'reads a list of orders from Shopify.'],
  ['trello', 1, { resource: 'card', operation: 'create' }, 'creates a card in Trello.'],
  ['googleDrive', 3, { operation: 'download' }, 'downloads a file from Google Drive.'],
  ['googleDrive', 3, { resource: 'fileFolder' }, 'looks for files and folders in Google Drive.'],
  ['googleCalendar', 1.3, {}, 'creates an event in Google Calendar.'],
  ['postgres', 2.6, { operation: 'executeQuery' }, 'runs a database query on Postgres.'],
  ['postgres', 2.6, { operation: 'upsert' }, 'adds or updates a row in Postgres.'],
  ['httpRequest', 4.3, { url: 'https://api.weather.example/v1/today?key=abc' }, 'calls the web service at api.weather.example.'],
  ['httpRequest', 4.3, { url: '=https://{{ $json.shop }}.example/orders' }, 'calls a web address that is worked out while it runs.'],
  ['httpRequest', 4.3, {}, 'calls another web service.'],
  ['emailSend', 2.1, {}, 'sends an email.'],
  ['code', 2, { jsCode: 'return []' }, 'runs a piece of custom code.'],
  ['set', 3.4, {}, 'sets or changes fields in the data.'],
  ['wait', 1.1, {}, 'waits before going on.'],
  ['respondToWebhook', 1.5, {}, 'sends the answer back to whoever called the web address.'],
  ['@openAi', 2, { resource: 'image' }, 'makes a picture with OpenAI.'],
  ['@vectorStorePinecone', 1.3, { mode: 'insert' }, 'saves documents in Pinecone so an AI step can search them.'],
  ['@guardrails', 2, { operation: 'sanitize' }, 'takes private details or keys out of a text.'],
  ['executeWorkflow', 1.3, {}, 'runs another n8n workflow.'],
];
test.each(cases)('%s %s %j', (type, version, parameters, sentence) => expect(said(type, version, parameters)).toBe(sentence));

const starts: [string, number, string][] = [
  ['webhook', 2.1, 'Starts when another system calls its web address.'],
  ['scheduleTrigger', 1.3, 'Starts by itself, on a timer.'],
  ['gmailTrigger', 1.3, 'Starts when a new email arrives in Gmail.'],
  ['stripeTrigger', 1, 'Starts when something happens in Stripe.'],
  ['errorTrigger', 1, 'Starts when another workflow fails.'],
];
test.each(starts)('%s starts it', (type, version, sentence) => expect(began(type, version)).toEqual([sentence]));

describe('says less when it is not sure', () => {
  test('a step from outside n8n', () => {
    const { steps } = packOf(line([step('Go', 'manualTrigger'), step('Banner', 'n8n-nodes-bannerbear.bannerbear')]));
    expect(steps[0]).toEqual({ name: 'Banner', text: "uses Bannerbear (not one of n8n's own steps).", known: false });
  });
  test('an operation that is worked out while it runs', () => expect(said('slack', 2.4, { operation: '={{ $json.what }}' })).toBe('uses Slack.'));
  test('an operation nobody has heard of', () => expect(said('slack', 2.4, { operation: 'levitate' })).toBe('uses Slack.'));
  test('a version newer than the table: no default is assumed', () => expect(said('gmail', 99, {})).toBe('uses Gmail.'));
  test('names of built-in things are not words', () => {
    for (const word of ['constructor', 'toString', '__proto__']) {
      expect(said('slack', 2.4, { operation: word })).toBe('uses Slack.');
      expect(said('slack', 2.4, { resource: word })).toMatch(/^(?:uses Slack|sends a message with Slack)\.$/);
    }
  });
  test('the first Gmail step started on "draft", the newer one on "message"', () => {
    expect(said('gmail', 1, { operation: 'create' })).toBe('writes a draft email in Gmail.');
  });
});
