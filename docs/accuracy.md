# How often is a sentence right?

Counted on 30 December 2026, with 32 public workflows from n8n's template library that were kept aside while the rules were written. They belong to their authors, so they are not in this repo.

| | Sentences | Share |
|---|---|---|
| Right | 580 | 98.1% |
| Only names the app ("uses Discord") | 8 | 1.4% |
| Wrong | 3 | 0.5% |
| **All** | **591** | |

That is 543 steps and 48 lines about what starts the workflow. A step counts as wrong when its action is wrong, or when the page sends the reader to the wrong next step.

This is a count of the first run, before anything was fixed. It says how the tool did on these 32 files. Yours may use other steps.

## The three wrong ones

| What the page said | What was true | Now |
|---|---|---|
| "This path ends here. If it fails, step 22 is next." | Step 22 is next either way | Fixed: "It goes on to step 22, even if it fails." |
| The same, for step 17 of another workflow | The same | Fixed |
| "checks text against safety rules", for a step that hides personal data | It changes the text and does not only check it | Fixed: "takes private details or keys out of a text" |

## The eight that say little

- Six use steps from outside n8n: Ambriel, Sleeper and Skip Calls. The page says they are not n8n's own and stops there.
- A Discord step picks its action from the type of connection, and there is no rule for that yet.
- A Google Sheets step names an action, `getRows`, that n8n does not have.

## How it was checked

- **The action.** Each sentence was read beside n8n's own label for the same step, version and action.
- **The next step.** A second script, written separately, read the lines in the raw file and compared every "step 7 is next" with them. Where the two disagreed, the file was opened to see which was right.
- **The rest.** The same was done for AI models and tools, the three warnings, the number of accounts, and the steps n8n never reaches. No mistakes turned up there.

The rules and the check come from the same project, so this isn't an outside review. If a sentence is wrong for your workflow, [tell me](../CONTRIBUTING.md).

## Found with a real import

Two real workflows and one invented one were imported into an empty n8n 3.7.8 with **Import JSON**, each as the cleaned copy this tool makes. Every step arrived. Three things changed the tool:

- **The timezone and the error workflow stay behind.** The import brings the steps and the lines, not the workflow settings. The set-up list now asks for them again.
- **Account names disappear from the steps.** n8n takes them off when the accounts do not exist there, so the list says which account goes in which step.
- **A line into an AI model is dropped** when the model is wired like an ordinary step. The run then stops early and still shows as a success. The page now says which steps n8n never reaches.
