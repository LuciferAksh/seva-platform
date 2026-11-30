# Seva pitch verification — 30 November 2026

Seva's hosted coordination workflow passed a controlled synthetic test. This is a working demonstration of NGO coordination; it is not a certified emergency service, a hospital availability feed, or evidence of real-world deployment impact.

## Verified live

| Boundary | Evidence |
|---|---|
| Coordinator browser → shared API | Existing signed-in coordinator loaded the deployed Supabase-backed dashboard. |
| Report intake → AI → persistence | A labelled synthetic water report returned HTTP 200, `processing_mode=groq`, and status `new`. Repeating its submission ID returned the same report. |
| Suggestions → coordinator assignment | Deployed AI suggestions returned a candidate; coordinator dispatch returned 200; a repeated dispatch returned 409. |
| Volunteer-owned assignment | The verified test account's dashboard included the assigned report. Directory reads and dispatch attempts from that account returned 403. |
| Evidence → private storage | The volunteer API accepted a synthetic PNG, returned `pending` review, and served the image to its owner. Anonymous image access returned 401. |
| AI evidence review | AI flagged the synthetic image as unrelated. Its objection was shown to the coordinator and supplied no confirmed impact count. AI remains advisory. |
| Rejection → resubmission | Coordinator rejection kept the mission active; volunteer resubmission returned to pending review. |
| Browser approval → completed | The coordinator entered zero confirmed people and approved the synthetic mission in the live UI. The report became completed and the volunteer became available. |
| Impact integrity | The mission added no people helped. AI estimates cannot populate approved impact when the coordinator leaves the count blank. |
| Notifications | Dispatch and approval outbox records became `sent`; Brevo delivery events confirmed the dispatch email to the already authorized test alias. Approval-email inbox delivery was not independently confirmed. |
| Hospital lookup → UI | The user's Knowledge Park report displayed named hospitals, approximate straight-line distances, and directions links. Main Overpass servers were unavailable; the labelled Nominatim fallback returned actual OSM search results. |
| Production authentication | Anonymous dashboard returned 401; production demo-session creation returned 404. |
| Portal and PWA assets | Public, coordinator, volunteer, verification, manifest, and service-worker routes returned 200. Offline shell generation passed the build. A fresh device installation/offline rehearsal was not repeated in this audit. |
| Automated regression | 31 backend tests passed; TypeScript and production frontend build passed. Render's frontend dependency audit reported zero vulnerabilities during deployment. |
| Cleanup | Only this run's synthetic report, assignment, completion, outbox rows and two uploaded images were removed. Original dashboard totals and volunteer availability were restored. The user's Knowledge Park report and volunteer profile were retained. |

The volunteer signup email and saved help preferences were also observed in the existing test account and Brevo events. This audit reused that verified account; it did not repeat signup/password-reset email entry in the browser. The earlier connected-deployment report records voice, image and public Turnstile intake checks. This audit exercised fresh signed-in text intake, not a fresh public CAPTCHA submission or a fresh voice recording.

## Fixes included

- Two Overpass providers with bounded timeouts, named facility parsing, hourly coarse-area cache, actual-pin distance filtering, and up to three results per facility type.
- A limited hospital-search fallback and permanent external map-search links for hospitals, pharmacies and emergency departments. Errors remain inside the facility panel and do not disable dispatch.
- Hospital building/POI duplicates close to the same location are merged before selecting results.
- City and neighbourhood names no longer create a seemingly confirmed dispatch pin. A supplied GPS/map coordinate is required for directions and nearby lookup. Previously saved reports are not rewritten.
- AI evidence flags go to human review. Only an explicit coordinator count contributes to approved impact.

## Free-provider constraints

The [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) permits moderate, on-demand use, requires attribution and identifying requests, caps the application at one request per second, and prohibits autocomplete/systematic POI harvesting. The fallback performs a single limited best-match hospital search after Overpass failure, serializes requests in the one API process, and shares the hourly area cache. It does not claim a complete directory. Attribution appears beside the results. `NOMINATIM_SEARCH_URL` can switch providers through backend environment configuration; setting it to an empty string disables this fallback. A multi-process or multi-instance deployment needs a shared provider limiter before scaling.

The [Overpass public-instance documentation](https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances) warns that free services can be overloaded. Hospital results do not establish opening hours, emergency capability, beds, medicine stocks, or live availability. External searches remain available when all providers fail. A provider request contains the coarse area only, not report text, reporter identity, or exact household coordinates.

## Pitch rehearsal

1. Open the API health URL and sign in before the presentation; Render Free may need 50 seconds or more to wake. Allow additional time for the first facility lookup; subsequent area lookups are cached.
2. Use a verified volunteer account and a pinned, clearly labelled demo report. Describe precisely what help is needed; vague voice transcripts cannot establish urgency or the appropriate response.
3. Demonstrate public reporting, coordinator review, volunteer assignment, evidence submission, and coordinator approval as separate roles. Use a separate browser profile for a second simultaneous identity.
4. Show the original report and AI suggestions as information to review. Demonstrate the hospital fallback notice and explain that the directions/search links open external maps.
5. Keep demo counts at zero and remove test records after rehearsal. Never present synthetic evidence as a real delivery.

## Before an operational NGO/government pilot

- Have the partner validate urgency categories, AI extraction quality, language coverage, volunteer qualifications and escalation procedures with representative field cases. The displayed reliability score is a prototype baseline, not a vetted performance history.
- Add coordinator correction, cancellation/reassignment and volunteer availability management for real operations; the current tested flow handles dispatch, evidence rejection and completion.
- Establish organization-specific access and audited coordinator provisioning. The current demo has one shared coordination scope and a two-email administrator allowlist; it is not a multi-NGO tenancy model.
- Replace the shared temporary coordinator password with individual credentials before inviting external evaluators. The password was not changed automatically during this audit.
- Agree data consent, retention/deletion, incident audit history and ownership; verify backups/restores and provider-region requirements with the partner.
- Test realistic concurrency, provider quotas, delayed notifications and monitoring. Email retries currently require another dispatch/review action or the coordinator retry endpoint; there is no independent durable retry worker.
- Rehearse a real authorized delivery-photo review, mobile PWA installation, offline capture/reconnect and accessible field use. This test used synthetic evidence and does not validate real photo authenticity or field conditions.

No GCP resources, paid plans, unrelated databases, or old Firebase records were changed in this verification.
