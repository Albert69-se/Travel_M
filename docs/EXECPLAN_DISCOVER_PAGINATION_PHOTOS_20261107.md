# Discover pagination and photos

Objective: Replace expanding results with numbered pages and surface attractions with reliably matched photos first; improve Wikimedia photo coverage with attribution.

Current state: 200 local OSM records, 24 initially shown, show-more grows the list; two curated images and lazy Wikimedia fallback. GitHub main adds a test report only; live catalog matches local source.

Success: page controls work with filters, page size, grid/list and maps; page changes return to results; curated photo records are strongly matched and credited; no unrelated server changes are overwritten.

Steps: (1) collect verified, licensed photo matches; (2) implement stable photo-first ordering and accessible pagination; (3) test filtering, pagination, photos, build and browser; (4) deploy only necessary files with rollback and check live.

Risks: imperfect external matching, unavailable image hosts, and deployment drift. Keep conservative matching, attribution, fallback, and compare server files before deployment.

Progress: Implemented numbered pages, photo-first ordering and 15 credited photo records. Desktop and mobile browser checks passed locally and on the public site; 78 tests and build passed. Deployed only catalog files; service and file hashes verified. Visible thumbnails loaded. VPS rollback: discover-rollback-20261107-165029. GitHub main contains one newer test report; changes remain local and are not pushed.
