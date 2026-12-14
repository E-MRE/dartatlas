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

The experimental Floorplan 0.11 adapter emits files, symbols and import edges only. Supply a separate architecture.json to the Floorplan builder. No viewer is bundled.

## Check changes

```sh
dart format --output=none --set-exit-if-changed bin lib test
dart analyze
dart test
```

## Roadmap

1. Keep the graph independent of frameworks. Test declaration identity, multi-field declarations, cycles, package imports and partial analysis.
2. Add optional Flutter conventions and trace evidence. Keep inferred bindings separate from resolved calls. Expose the graph via a Floorplan adapter with localized controls and original symbol names.
3. Measure change impact against known edits and tests. Avoid matching by method name alone.
4. Validate on independent projects and publish only after reviewing compatibility, privacy, licensing and examples.
