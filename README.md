# Automation Handover Pack

**"It stopped. What do I do?"** Answer that before your client asks.

You built a workflow in n8n for someone who will never open n8n. Drop the workflow file on this page and you get the first draft of a page they can read: who to call, which accounts it needs, and what it does in plain sentences.

![A workflow file is opened, the page appears, the contact and an account owner are filled in, and the text is copied](docs/media/demo.gif)

**[Open it](https://rehan-decodes.github.io/automation-handover-pack/)**. It's free and there's no account. The file is read in your browser and isn't sent anywhere.

## What your client gets

One printed page. This bakery is invented:

![A printed page for a cake order workflow: what to do when something goes wrong, seven accounts with a line for the owner, and eleven numbered steps](docs/media/printed.png)

The dotted lines are for you. Who owns the Google account, who to call, when it was last tested and what it must never do aren't in the file, so the tool leaves them empty and doesn't guess.

A second page lists what to do when the workflow moves to another n8n: which account goes in which step, which web addresses change, and which settings n8n leaves behind.

## Three things it warns about

- No error workflow is set, so nobody is told when it fails.
- A step carries on after an error, so a failed run can look finished.
- It works with dates or times, but no timezone is set.

That's all it checks. It gives no score, and a page without warnings doesn't mean the workflow is safe.

## How accurate is it?

32 public workflows were kept aside while the rules were written, and then counted. Of 591 sentences, 580 were right, 8 only named the app, and 3 were wrong. The three are fixed now, and [each one is listed](docs/accuracy.md).

It uses fixed rules, not AI, so the same file always gives the same page. When it doesn't know a step, it says "uses Discord" and stops there. Read every line before you send it. Only then tick the box that takes the "first draft" note off.

## What it never prints

The page shows step names, app names, account names, and the host of a web address, such as `api.example.com`. It doesn't print message texts, code, headers, full addresses or anything else typed into a step. A name that holds an email address or looks like a key is left out.

A password used as a step name would still show, so look at the names.

You can also save a cleaned copy of the workflow file. That takes out saved sample data and text that looks like a key, then lists the places you should read yourself. It's **cleaned, not guaranteed clean**.

## On the command line

You need Node 24. Nothing to build:

```bash
git clone https://github.com/rehan-decodes/automation-handover-pack.git
cd automation-handover-pack
node cli/index.ts workflow.json > handover.md
```

It writes the same Markdown as the "Copy as Markdown" button. To run the page itself, use `npm ci` and `npm run dev`.

## Limits

- One workflow at a time, up to 5 MB.
- n8n only, and the page is in English.
- Steps from outside n8n get "uses" and a name.
- It doesn't say how often a timer runs, or which spreadsheet or channel a step uses.
- Step names and default choices come from n8n 3.7.8, with older steps from 2.50.22 and 1.123.113.

## Credits

No package is shipped to your browser. Step names and defaults are facts read from n8n's published packages, and none of its code is included. The fonts are Inter and Bricolage Grotesque, under the SIL Open Font License.

## License

MIT. Made by [Rehan Ur Rashid](https://rehanurrashid.com). What a client needs to know about a workflow is on [the project page](https://rehanurrashid.com/open-source/n8n-workflow-documentation/), and the way of working behind it is the [Prove and Undo playbook](https://github.com/rehan-decodes/prove-and-undo).

Not affiliated with n8n.
