# IP to Country Lite

This directory contains the unmodified **December 2026 DB-IP IP to Country Lite** database, compressed as distributed by the publisher. It includes IPv4 and IPv6 country data. It is lookup data, not application code or private visitor data.

- Attribution: [IP Geolocation by DB-IP](https://db-ip.com)
- License: [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
- Publisher and usage terms: <https://db-ip.com/db/download/ip-to-country-lite>
- Download source and SHA-256: `database.json`.
- Download verified against the publisher's SHA-1 `4b021e5c70e810a04ef3eee0eafe85b4b232dd9c` for the uncompressed MMDB.

The Lite database has reduced coverage and accuracy. IP location identifies a network address's country/region, not a person's identity, residence or precise position. The visitor list, visitor details, traffic analysis and country overview display the attribution link.

To update, replace the compressed MMDB with a newer official Country Lite release, update the release/source/SHA-256 in `database.json`, run `pnpm ip:check` and geolocation regressions, rebuild, and restart the application. The process caches one validated database reader until restart. No download or database update runs during a visit.
