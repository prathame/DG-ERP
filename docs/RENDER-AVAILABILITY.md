# Render availability

## What was found (2 January 2027)

The Blueprint uses free compute for `dhandho-2kdx`. Render sleeps free web services after 15 minutes without inbound traffic; the next request wakes the process, typically in about a minute. Free workspaces share 750 running hours per month and can be suspended when those hours are exhausted. Free instances can also restart independently of traffic.

The repository already had a ten-minute GitHub Actions ping. Recent scheduled runs appeared at 01:26, 08:41, 16:56 and 22:29 UTC on January 1, and 02:50 and 09:45 UTC on January 2: gaps of hours, not ten minutes. A failed run timed out after 60 seconds; the latest run returned HTTP 429 (Too Many Requests). The available logs do not establish which layer emitted the 429. This establishes gaps in the warming coverage, not the cause of every outage. A direct `/api/hello` check returned HTTP 200 in 0.68 seconds during this investigation; that is a point-in-time check, not uptime verification.

Sources: [Render free-instance limits](https://render.com/docs/free), [GitHub schedule caveats](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

## Free setup: external warming monitor

Configure this in an external scheduler such as [cron-job.org](https://cron-job.org/en/):

| Setting          | Value                                         |
| ---------------- | --------------------------------------------- |
| URL              | `https://dhandho-2kdx.onrender.com/api/hello` |
| Method           | GET                                           |
| Interval         | Every 5 minutes (`*/5 * * * *`)               |
| Credentials/body | None                                          |
| Expected result  | HTTP 200; JSON with `ok: true`                |

This endpoint does not query the database or access tenant data. Do not ping financial, login, subscription or messaging endpoints. The monitor must run outside Render and outside an open browser/mobile app. A timer inside the sleeping server cannot wake it, and mobile apps can be suspended in the background.

cron-job.org's free request timeout is 30 seconds, so a first request to a cold service can time out while still initiating wake-up. Confirm a subsequent run succeeds; review job history and any automatic disabling after repeated failures. A successful ping proves the process responds, not that database queries or user workflows are healthy. Use `/api/ready` separately when investigating database availability, not for frequent warming.

**Activation is still required:** no external monitor account was connected or configured during this change. Merging the code does not create this job. Verify execution history stays below the 15-minute idle threshold with all apps closed. Monitor Render workspace hour usage, especially if more than one free service shares it.

## Repository backup

`keep-alive.yml` stays at ten-minute frequency, offset from the top of the hour. It now allows three bounded 90-second attempts and checks JSON success rather than accepting any HTTP 200 loading page. The job has no repository token permissions and no dependency on app builds. `/api/hello` sets `Cache-Control: no-store`.

This improves recovery when a scheduled run actually starts; it cannot make GitHub execute on time. It must not be described as reliable always-on hosting. Scheduled runs execute the default branch version, so these changes take effect only after merge. GitHub usage quotas/billing still apply, particularly for private repositories.

## Reliable production option

Upgrade this **web service's compute**, not merely the workspace subscription, to paid compute. Render currently lists entry paid web-service compute at $7/month. Paid compute removes free-tier idle sleeping; it does not eliminate all possible outages or pay for databases/other services. No paid plan change was made.

[Render pricing](https://render.com/pricing) · [cron-job.org timeout/frequency FAQ](https://cron-job.org/en/faq/)
