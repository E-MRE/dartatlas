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

Impact walks incoming edges and returns each reachable consumer once with the edge toward the requested target. Names must be unique. Use an exact ID when a name is ambiguous. File impact follows imports. Member impact follows captured static references. A missing edge does not imply safety. Dynamic dispatch, providers, generated routes, exports, test coverage and runtime configuration require additional analysis. Local declarations are metadata on the containing declaration.

The low-level `floorplan` command exports files, symbols and imports for a custom architecture.json. The optional adapter below builds the architecture and HTML automatically.

## Explore Flutter request paths

From this checkout, use Node 22+ and a trusted local copy of [Floorplan 0.11.0](https://github.com/haydenschmitty/floorplan/tree/v0.11.0). The adapter invokes that copy's builder. The viewer is not bundled. Set FLOORPLAN_SKILL to the directory containing scripts/build.mjs and assets/page-safety.mjs.

```sh
mkdir -p .dartatlas
dart run bin/dartatlas.dart scan /path/to/package --flutter > .dartatlas/graph.json
dart run bin/dartatlas.dart traces .dartatlas/graph.json > .dartatlas/traces.json
node tool/map.mjs .dartatlas/graph.json .dartatlas/traces.json "$FLOORPLAN_SKILL" .dartatlas/maps
```

Use a fresh output directory each time. Open `.dartatlas/maps/index.html` locally. The four views share one search and selection within the page. Switching views preserves the exact declaration even when there are no matches. Reloading resets both.

- **Mimari** opens first. Browse modules or search declarations, including private members, by name or file.
- **Ekranlar** shows detected routes, possible destinations from route construction in a page or its state, and associated entry points. Without routes, Page/Screen class names are only hints.
- **Akışlar** lists candidate API chains. Select **Haritayı aç** to inspect the embedded map. When there are no traces, the import map is available under Mimari.
- **Etki analizi** follows incoming graph edges from a selection and its members. Each consumer appears once, at its minimum distance. This is a static estimate.

Inside a map, select a block. Expand **Kod ayrıntıları** to inspect a file, class, fields, methods and local variables. Select **Akışlar** to step through a request. Interface labels are localized for Turkish and identifiers retain their source spelling. The adapter targets a specific viewer template. Check the generated pages before changing versions.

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
node --test tool/dashboard.test.mjs
```

## Roadmap

1. Keep the graph independent of frameworks. Test declaration identity, multi-field declarations, cycles, package imports and partial analysis.
2. Extend the optional Flutter conventions and validate more routing and dependency injection patterns.
3. Measure change impact against known edits and tests. Avoid matching by method name alone.
4. Validate on independent projects and publish only after reviewing compatibility, privacy, licensing and examples.
