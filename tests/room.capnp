using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "chapter", worker = (
      compatibilityDate = "2026-11-12",
      modules = [(name = "index.js", esModule = embed "../.cloudflare/output/v0/workers/default/bundle/index.js")],
      durableObjectNamespaces = [(className = "CouncilRoom", uniqueKey = "test-room", enableSql = true)],
      durableObjectStorage = (inMemory = void),
      bindings = [(name="ROOM_CREATION", service=(name="limiter", entrypoint="CreationLimit")), (name = "COUNCIL_ROOMS", durableObjectNamespace = (className = "CouncilRoom"))]
    )),
    (name="chapter-preview", worker=(
      compatibilityDate="2026-11-12",
      modules=[(name="index.js", esModule=embed "../.cloudflare/output/v0/workers/default/bundle/index.js")],
      durableObjectNamespaces=[(className="CouncilRoom", uniqueKey="preview-room", enableSql=true)],
      durableObjectStorage=(inMemory=void),
      bindings=[(name="ROOM_CREATION", service=(name="limiter", entrypoint="CreationLimit"))])),
    (name="limiter", worker=(compatibilityDate="2026-11-12",
      modules=[(name="limit.js", esModule=embed "limit.runtime.js")])),
    (name = "room-test", worker = (
      compatibilityDate = "2026-11-12",
      modules = [(name = "test.js", esModule = embed "room.runtime.js")],
      bindings = [(name = "APP", service = "chapter"), (name = "PREVIEW", service = "chapter-preview")]
    ))
  ]
);
