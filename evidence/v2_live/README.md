# The live system over time

Once a minute, a logger records whether the page is up to date, how long batches take, restarts, memory and disk
(`deploy/soak.py`). Payments arrive at about one a second, on one 4-core machine in Azure and on a Mac.

**Both runs are still going.** These are the results so far, read on 27 December 2026 at 08:42 UTC:

| | Azure | Mac |
|---|---:|---:|
| Planned length | 24 hours | 7 days |
| So far | 18.0 h | 17.6 h |
| Page under a minute old | 1,045 of 1,045 checks | 1,019 of 1,019 checks |
| Restarts | 0 | 0 |
| 95% of batches took at most (first tenth of the run, last tenth) | 7.0 s, 6.3 s | 4.3 s, 4.4 s |
| 95% of payments decided within (typical) | 14.3 s | 12.5 s |

## The first run failed

It lasted 1.5 hours. The page was up to date in only 67% of the checks, and the job restarted 3 times. After about 15 minutes the
driver could not reserve memory for a join, so the page stood still for 8 minutes until the join timed out. Finished batches were never
released from memory. The cause and the fix are in the [interview guide](../../docs/v2/INTERVIEW.md#tell-me-about-a-hard-bug), and the log is
`azure-first-run-failed.jsonl`.

## Worker memory

The memory of each Spark worker rose for the first hours, from about 1.7 GB to 2.2 GB of its 2.6 GB limit. The largest part is the
executor's heap, which is capped at 1 GB. On Azure the heap is now full, and the total did not change between the last two readings, half an hour
apart. No process has been killed. The full runs will show whether it stays there.

## Other checks on the live site

| Check | Result |
|---|---|
| Deleted the server and created it again from `main` | The site answered after 4 min 31 s |
| Scored recent payments again offline and compared them | 305 checked, 0 different |
| Looked for open ports from outside | Only 443, and 22 for the address that set it up |
| Hourly clean-up on live tables | Finishes every hour, without interrupting scoring |

Sum up a log with `python3 deploy/soak.py report evidence/v2_live/azure-first-run-failed.jsonl`.
