# Architecture rules

- Personal appearance is applied through root theme attributes and stored locally under a location-and-GHL-user-scoped key; this keeps presentation preferences independent without changing shared business data.
- Vacation entitlements are preserved by year in employee records and balances are read through the location-scoped vacation_balances function; calendar-year renewal never overwrites historical allocations or adds prior unused days.- Lockfile tarball URLs must point to the public npm registry, never the sandbox-only npm-cache host; the publish server cannot resolve that host.
