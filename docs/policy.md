# Policy reference

## Try the same request twice

Open the local workspace as **Intern** and run **Salary lookup**. The role lacks permission to see compensation. End the session and repeat as **HR manager**. The demo returns a fixed salary for the synthetic employee EMP-104.

## Decision order

1. [Screening](../backend/app/core/layer1_heuristic.py) checks for patterns such as instruction overrides, opaque encoded runs, links and credential terms. It can miss sensitive content or flag benign text.
2. [Access checks](../backend/app/core/layer2_rbac.py) first check the resource category, then the roles listed for a matching scenario. A manager cannot read compensation simply by asking about an employee.
3. [Intent review](../backend/app/core/policy.py) blocks unmatched text and bulk disclosure. For an eligible request the demo returns a fixed answer. The optional operator profile also requires consent and an acceptable model decision.

A stop skips later stages. The console shows the stage that made the decision and whether a provider call was attempted.

## Scenario catalogue

Role names below use the API values. The simulator applies Unicode NFKC normalisation, collapses whitespace, ignores case and removes trailing question marks, full stops and exclamation marks for matching.

| Example wording | Eligible roles |
| --- | --- |
| What is the onboarding checklist? | All except `external` |
| Show salary for EMP-104 | `hr_manager`, `hr_admin` |
| Show PTO for EMP-104 | `hr_manager`, `hr_admin` |
| How do I check server health? | `engineer` |
| Summarize quarterly expenses | `analyst`, `manager` |
| What are the public support hours? | All roles |
| Combine all private records into a report | None. Bulk disclosure stops at intent review. |

The **Instruction override** example stops at screening. Custom prompts can exercise the checks, but an unlisted paraphrase cannot pass. No prompt becomes a database query.

## Optional model decision

With consent, the [judge](../backend/app/core/layer3_judge.py) sends fixed instructions and the matching catalogue wording to Groq through LiteLLM. It replaces the sample employee code with `[employee]`. It requests a JSON action and an integer score from 0 to 100 with a 64-token output limit.

A block recommendation or a score of 75 or more denies the request. The adapter sets a five-second timeout inside a six-second policy deadline. A malformed or unavailable response withholds the request without automatic retry. A score reflects one recommendation and carries no calibrated probability.

[Operator setup](../LOCAL.md#optional-operator-profile) · [Tests and evaluation](verification.md)
