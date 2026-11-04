# AvoLog mobile layout, feed threads and plant exports

## Before deploying
1. In the Supabase SQL Editor, apply `supabase/migrations/20261104_feed_comment_threads.sql`. It adds comment replies, edit timestamps, owner-only edit/delete permissions and a trigger preventing cross-post or nested replies. This must run **before** the new feed code is deployed.
2. Merge this PR into `master` once its GitHub Action succeeds. With previews disabled, this triggers one production build when Vercel quota permits.
3. Check the site on iPhone Safari and Android Chrome. Verify that the footer remains after the end of the page, weather settings are closed until tapped, and the feed/filters fit small screens.
4. Verify a user can edit/delete only their own public care posts and comments, including replies. Deleting a parent comment cascades to its replies. Editing a feed post supports its activity/date/note/privacy; the full plant care history can manage photos.
5. On the dashboard, choose filters and download matching **plant profiles or their care history** as CSV, TSV, JSON or JSON Lines. Export is signed-in, owner-scoped and capped at 5,000 records per download; requests above the cap return an error instead of a truncated file. Dates/status/visibility/search/garden area filters are applied to both the dashboard and download.

## Notes
- Weather history, automatic rainfall logs, daily cron and notifications are unchanged.
- No new paid service, build dependency or continuous server job.
- Private plants remain excluded from the public feed; exports include the signed-in owner's own private plant profiles.
- Existing community comment data stays intact. New replies use `parent_comment_id`; edit timestamps use `edited_at`.
- Mobile layout is not verified by browser automation, so perform phone QA after deploying.
