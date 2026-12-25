using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    # Durable Objects keep SQL only on a disk; scripts/test-runtime.mjs gives them an empty folder each time.
    (name = "disk", disk = (writable = true)),
    (name = "chapter", worker = (
      compatibilityDate = "2026-11-12",
      modules = [(name = "index.js", esModule = embed "../.cloudflare/output/v0/workers/default/bundle/index.js")],
      durableObjectNamespaces = [(className = "CouncilRoom", uniqueKey = "test-room", enableSql = true), (className = "Budget", uniqueKey = "test-budget", enableSql = true), (className = "World", uniqueKey = "test-world", enableSql = true), (className = "Handover", uniqueKey = "test-handover", enableSql = true)],
      durableObjectStorage = (localDisk = "disk"),
      bindings = [(name="ROOM_CREATION", service=(name="limiter", entrypoint="CreationLimit")), (name = "COUNCIL_ROOMS", durableObjectNamespace = (className = "CouncilRoom")), (name = "BUDGET", durableObjectNamespace = (className = "Budget")), (name = "WORLD", durableObjectNamespace = (className = "World")), (name = "HANDOVER", durableObjectNamespace = (className = "Handover")), (name = "HANDOVER_LIMIT", service = (name = "limiter", entrypoint = "CreationLimit"))]
    )),
    (name="chapter-preview", worker=(
      compatibilityDate="2026-11-12",
      modules=[(name="index.js", esModule=embed "../.cloudflare/output/v0/workers/default/bundle/index.js")],
      durableObjectNamespaces = [(className = "CouncilRoom", uniqueKey = "preview-room", enableSql = true), (className = "Budget", uniqueKey = "preview-budget", enableSql = true), (className = "World", uniqueKey = "preview-world", enableSql = true), (className = "Handover", uniqueKey = "preview-handover", enableSql = true)],
      durableObjectStorage=(localDisk="disk"),
      bindings=[(name="ROOM_CREATION", service=(name="limiter", entrypoint="CreationLimit"))])),
    # One megabyte for everything, and deleted photos go after most of a second.
    (name = "chapter-small", worker = (
      compatibilityDate = "2026-11-12",
      modules = [(name = "index.js", esModule = embed "../.cloudflare/output/v0/workers/default/bundle/index.js")],
      durableObjectNamespaces = [(className = "CouncilRoom", uniqueKey = "small-room", enableSql = true), (className = "Budget", uniqueKey = "small-budget", enableSql = true), (className = "World", uniqueKey = "small-world", enableSql = true), (className = "Handover", uniqueKey = "small-handover", enableSql = true)],
      durableObjectStorage = (localDisk = "disk"),
      bindings = [(name="ROOM_CREATION", service=(name="limiter", entrypoint="CreationLimit")), (name = "STORAGE_MB", text = "1"), (name = "DELETED_PHOTOS_DAYS", text = "0.00001"), (name = "AI_NEURONS_A_DAY", text = "175"), (name = "AI", service = (name = "limiter", entrypoint = "PretendAI"))]
    )),
    (name="limiter", worker=(compatibilityDate="2026-11-12",
      modules=[(name="limit.js", esModule=embed "limit.runtime.js")])),
    (name = "room-test", worker = (
      compatibilityDate = "2026-11-12",
      modules = [(name = "test.js", esModule = embed "room.runtime.js"), (name = "photos.runtime.js", esModule = embed "photos.runtime.js"), (name = "world.runtime.js", esModule = embed "world.runtime.js"), (name = "handover.runtime.js", esModule = embed "handover.runtime.js")],
      bindings = [(name = "APP", service = "chapter"), (name = "PREVIEW", service = "chapter-preview"), (name = "SMALL", service = "chapter-small")]
    ))
  ]
);
