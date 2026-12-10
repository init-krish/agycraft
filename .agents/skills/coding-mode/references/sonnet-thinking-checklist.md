# Universal Boundary Propagation Checklist

Ask these five questions for every stateful or concurrent module:

1. **Input & Read/Write Symmetry:**
   - Are malformed types, `NaN`/`Infinity`, empty strings, and out-of-range values rejected identically across constructors, mutators, and read/inspection helpers?
   - If monotonic progression or state invariants apply on read methods, is initial state anchored at construction?
2. **Zero & Falsy Validity:**
   - Do valid zero, `false`, `""`, or `null` values survive presence checks without being swallowed by truthy (`||`, `if (val)`) fallbacks?
3. **Sync & Async Failure Cleanup:**
   - If an operation fails synchronously or rejects asynchronously, is transient tracking cleaned up in `catch`/`finally` so future retries never stall on stale state?
4. **Concurrency & Phase-Boundary Epoch Isolation:**
   - Do duplicate concurrent calls safely share or serialize work?
   - Does a monotonic generation/epoch token advance on **every** state boundary (`reset`, `trip`/`open`, `recovery`, `failover`, `cancel`) — not just `reset()` — so late completions or rejections from an earlier phase or probe cannot mutate newer state?
5. **Bounded Resource Ordering:**
   - Under capacity limits, are expired/completed items purged before live active work, preserving non-evictable in-flight state cleanly?
