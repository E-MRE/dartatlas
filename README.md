# DartAtlas

DartAtlas is an experimental local CLI for exploring a Dart or Flutter package. It resolves references with the Dart analyzer and exports a versioned JSON graph. The analysis engine runs independently of any viewer.

## Run from this checkout

Use Dart 3.11 or later in the Dart 3 series. Resolve this package's dependencies with `dart pub get`. The target project should already have a valid package configuration. DartAtlas does not install its dependencies.

```sh
dart run bin/dartatlas.dart scan /path/to/package > graph.json
dart run bin/dartatlas.dart impact graph.json 'Cart.add'
dart run bin/dartatlas.dart impact graph.json lib/cart.dart
dart run bin/dartatlas.dart floorplan graph.json > scan.json
```

Scan traverses lib, bin and test. Use `--no-tests` to skip test. Diagnostics go to stderr. Exit 2 means the snapshot is partial because some files have analyzer errors. These files keep their file node and error count. Their declarations are skipped. Do not store graph exports in a public repository. Names, types and relative paths can reveal private architecture.

## Read the graph

The `dart_atlas/1` snapshot has nodes and directed edges. File IDs are relative paths. Declaration IDs combine the file path, declaration offset and element kind. They are valid for one snapshot and can change when the source moves. A parent ID encodes containment. Edges point from a consumer to its dependency, with the source line on the consumer side.

Impact walks incoming edges and returns each reachable consumer once with the edge toward the requested target. Names must be unique. Use an exact ID when a name is ambiguous. File impact follows imports. Class impact includes the class and its members. Use `Cart` for a class, `Cart()` for its unnamed constructor. A callback tear-off creates a `references` edge, distinct from a `calls` edge. Local functions have their own declaration and call targets. A missing edge does not imply safety. Dynamic dispatch, providers, generated routes, exports, test coverage and runtime configuration require additional analysis. Local variables are metadata on the containing declaration.

The low-level `floorplan` command exports files, symbols and imports for a custom architecture.json. The optional adapter below builds the architecture and HTML automatically.

## Explore the standalone graph

Use Node 22+ and a modern browser with Map.groupBy and CSS zoom. The native viewer is one offline HTML file. It requires no Floorplan checkout, browser extension, server or package download.

```sh
mkdir -p .dartatlas
dart run bin/dartatlas.dart scan /path/to/package --flutter > .dartatlas/graph.json
dart run bin/dartatlas.dart traces .dartatlas/graph.json > .dartatlas/traces.json
node tool/atlas.mjs .dartatlas/graph.json .dartatlas/maps MyProject .dartatlas/traces.json
```

For plain Dart omit `--flutter`, the traces command and the final traces argument. Use a fresh output directory each time. Open `.dartatlas/maps/index.html` locally. Select a node to refocus, use + to expand its branch, drag blank space to pan and use the breadcrumb or back arrow to return. Search selects a declaration by identity. Text stays in the box without filtering away related symbols. The panel icon next to **Başa dön** toggles the inspector while preserving the graph. The ellipsis expands long paths. Reloading resets selection.

- **Mimari** starts at the project root. Folder and file selections can switch between containment and grouped project imports. Counts refer to import sites. File paths are structural groupings and carry no inferred business meaning.
- **Ekranlar** groups AutoRoute records by route class. Where no routes resolve, Page/Screen class names supply candidates. Evidence may follow createState, mixins, base classes and local View construction. A constructed destination may never be visited. Dynamic navigation, nested widgets and custom routing may be missed.
- **Akışlar** follows project-local calls, creations and method references. These branches are possible dependencies, without execution order or branch conditions. A class or folder summarizes outward edges. Optional Flutter request candidates annotate the graph. Dashed defaults depend on the calling context and stay out of impact calculations.
- **Etki analizi** walks incoming edges and retains one shortest path per consumer. Multiple references in the same declaration are grouped with source lines. A test main can contain many cases. Transitive impact does not predict a failing test or compilation error.

### Explore a code path

Select a symbol, then use **Akışlar**. **Keşfet** starts at that selection. Calls, object creations and callback references are grouped by target identity and kind. Branch search applies to this step only. Select a branch or press Right when there is exactly one exit. Filtering a fork down to one visible branch does not silently pick it. Use **Geri al**, Left or the sidebar to revisit an earlier step. A repeated symbol ends the walk. **Yolu oynat** replays the path you chose, including on plain Dart projects.

**Hedef seç** also works without starting a walk. It lists targets reachable from the current step. Preview a path, play it, or open it in the explorer. Breadth-first searches prefer direct code evidence, then references, then inferred bindings and screen associations. Within each tier shorter paths come first. At most three paths with distinct first branches are shown. This is a navigation aid, not a proof of execution order. A missing path can reflect incomplete static analysis.

The walk stays in memory for the selected root. Changing root or reloading discards it. Prepared Flutter tours remain independently playable.

### Guided request paths

In **Akışlar**, select a detected entry and press **Akışı oynat**. The origin menu distinguishes call sites, including separate views calling the same method. Regenerate traces to retain the page associated with each call site. Older traces can still show callers. With multiple operations, choose a path and press play. Playback pauses after manual steps, when the tab becomes hidden, or on initial load with reduced motion. Use the arrow buttons or Left/Right keys, click a step, or press Escape to return. Source links select the owning declaration on the graph.

Guided API playback illustrates static Flutter request candidates. It never runs the target application or sends a request. A missing candidate leaves the ordinary graph available.

## Optional Floorplan export

Use a trusted local copy of [Floorplan 0.11.0](https://github.com/haydenschmitty/floorplan/tree/v0.11.0). The adapter invokes its builder. Set FLOORPLAN_SKILL to the directory containing scripts/build.mjs and assets/page-safety.mjs.

```sh
node tool/map.mjs .dartatlas/graph.json .dartatlas/traces.json "$FLOORPLAN_SKILL" .dartatlas/export
```

The export generates a native index and separate Floorplan pages. Open a request candidate from Akışlar to follow its external link. Without candidates, the import map is linked from Mimari. The viewer template customizations are version-specific.

The `--flutter` option adds evidence to the snapshot. It can include relative endpoint and route paths. Keep snapshots, traces and HTML private. Only combine files from the same scan. The adapter does not send application requests.

### What counts as a match

- A view-like class or screen calls a Cubit. The analyzer resolves member references. Constructor links can lead back to a page or AutoRoute registration.
- A field initialized with a null-coalescing default selects a possible implementation. The trace follows up to four such calls. The first override is checked against observed named arguments. A missing constructor site is shown as uncertain.
- A named endpoint argument leads to a relative path or a template on an Endpoints class. A service lookup and a single matching registration lead to a RequestType verb. This convention covers a subset of Flutter applications.
- Static links in the snapshot stay independent of these inferred paths. Multiple runtime registrations, factories, overrides, callbacks and other HTTP libraries can produce gaps or false matches. The test block lists direct references, not coverage.
- With no matching traces the adapter builds an import map grouped by source directory. This does not prove the absence of network requests.

## Check changes

```sh
dart format --output=none --set-exit-if-changed bin lib test
dart analyze
dart test
node --test tool/*.test.mjs
```

## Roadmap

1. Keep the graph independent of frameworks. Test declaration identity, multi-field declarations, cycles, package imports and partial analysis.
2. Extend the optional Flutter conventions and validate more routing and dependency injection patterns.
3. Measure change impact against known edits and tests. Avoid matching by method name alone.
4. Validate on independent projects and publish only after reviewing compatibility, privacy, licensing and examples.
