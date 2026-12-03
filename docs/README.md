# SavePoint documentation

These documents describe the current SavePoint source tree. Current 0.2.4 changes and validation status are in the [changelog](../CHANGELOG.md); remaining device and product gates are tracked in the [pending list](../../pending.md).

- [App walkthrough](app-walkthrough.md) — current pages, responsive navigation, and local data behavior.
- [Database analysis](database-analysis.md) — persistence model, read/write flow, and data boundaries.
- [Data schema](db-schema.md) — item, history, preference, and backup shapes.
- [Metadata analysis](metadata-analysis.md) — provider flows, endpoint behavior, cache, and failure handling.
- [Metadata sources](metadata.md) — built-in providers, credentials, custom JSON sources, and Mix fetch.
- [Storage](storage.md) — browser mirror, Android encrypted storage, and metadata cache.
- [Architecture](arch.md) — storage, Rust detail cache, transports, benchmark logic and why it is built this way.
- [Packaging](packaging.md) — step-by-step APK build, including the Rust library.
- [Rust data core](../rust-data-core/README.md) — bounded native cache, ABI fallback and build/test commands.
- [File layout](file-schema.md) — source and Android project structure.
- [Requirements](requirements.md) — local preview and Android toolchain.
- [Changelog](../CHANGELOG.md) — current 0.2.4 release notes and earlier history.
