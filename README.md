# Enuygun Flight Search Load Test

This suite exercises the Enuygun flight search experience with [k6](https://k6.io/), focusing on the Istanbul ⇄ Ankara round trip flow described in the QA Engineer II case study.

## Scenario
- Visit the homepage (`/`) to warm up the session.
- Issue a search for Istanbul → Ankara with fixed departure/return dates, ensuring the search results page responds successfully.
- Collect response times, status codes, and error rates for the requests, enforcing the requirement that 95% of responses remain under 1500 ms and the HTTP error rate stays below 1%.

## Project Layout
```
load_tests/
  enuygun_search_test.js  # k6 script
  reports/                # k6 summaries are written here
    enuygun_search_summary.json (generated after a run)
```

## Prerequisites
1. Install k6 (`brew install k6` on macOS or follow https://k6.io/docs/get-started/installation/).
2. Ensure outbound HTTPS access to `https://www.enuygun.com`.

## Running the Test
From the repository root:
```bash
k6 run load_tests/enuygun_search_test.js
```

The script runs for 30 seconds with a single virtual user, outputting a human-readable summary and persisting detailed metrics in `load_tests/reports/enuygun_search_summary.json`.

## Interpreting Results
- **Console output** lists average and p95 response times plus the HTTP error rate for the search-page requests.
- **JSON report** contains raw metrics (iteration counts, HTTP failure rate, `http_req_duration`, and the custom `search_response_time` trend) alongside the configured thresholds.

## Test Execution Notes
1. Validate that k6 is installed (`k6 version`).
2. Execute the script with the command above.
3. Inspect the console summary and (optionally) open `load_tests/reports/enuygun_search_summary.json` to review structured metrics.
4. Compare measured values against the thresholds (`p95 < 1500 ms`, `http_req_failed < 1%`). k6 will flag threshold breaches automatically.
