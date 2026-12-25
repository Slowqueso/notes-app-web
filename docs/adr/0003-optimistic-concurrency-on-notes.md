# Optimistic concurrency on Notes

Each Note has a `version` that increments on every save. A save that carries a stale version is rejected with a conflict, and the UI lets the Owner reload or keep their copy. We chose this over last-write-wins because autosave from two tabs or devices could silently overwrite newer text. It is part of the API contract, so adding it later would be a breaking change.
