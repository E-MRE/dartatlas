# DartAtlas

[**Try the bookshop in your browser**](https://dartatlas.web.app/#en) · [Illustrated tour](https://github.com/E-MRE/dartatlas/blob/main/docs/first-tour.md) · [Install](#install) · [Türkçe](README.tr.md)

Explore a Dart or Flutter project in one offline map. Trace a button to a service, follow a value through the code, and find screens worth testing before you change a method.

![BookPage and LibraryPage reach ReadingList.save through BookCubit.remember.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/impact-en.svg)

Follow the book screen and you find the save operation. Trace callers back from save and you discover that the library uses it too. That’s a second screen for your test plan.

## What are you trying to find?

<details>
<summary>Which file defines this screen?</summary>

Architecture · Select BookPage to see lib/shop.dart and the members it defines.

![Architecture · Select BookPage to see lib/shop.dart and the members it defines.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map1-en.png)

</details>

<details>
<summary>How could a user reach this screen?</summary>

Screens · LibraryPage creates BookPage. A dashed line marks the possible transition.

![Screens · LibraryPage creates BookPage. A dashed line marks the possible transition.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map2-en.png)

</details>

<details>
<summary>What else happens when a book loads?</summary>

Flows · BookCubit.load branches to a catalog lookup and a reading list write.

![Flows · BookCubit.load branches to a catalog lookup and a reading list write.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map3-en.png)

</details>

<details>
<summary>Where are spaces removed from the book number?</summary>

Data journey · Follow rawIsbn through trim into the isbn used in the request URL.

![Data journey · Follow rawIsbn through trim into the isbn used in the request URL.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map4-en.png)

</details>

<details>
<summary>Which callers should I check before editing this method?</summary>

Impact analysis · Start at ReadingList.save and trace the direct caller and its callers.

![Impact analysis · Start at ReadingList.save and trace the direct caller and its callers.](https://raw.githubusercontent.com/E-MRE/dartatlas/main/docs/map5-en.png)

</details>

DartAtlas derives possible paths without running your app. Dynamic links can be missed. Maps can include file paths and service addresses.

> Six months from now, retrace in seconds the code path you spent hours understanding today.

Explore a Dart or Flutter package as a single offline HTML map. Find callers, compare possible paths and replay a code walkthrough without running the application. The viewer runs in a modern browser. It needs no server, Node.js or Floorplan.

[Türkçe kullanım](README.tr.md) · [Sample bookshop](example/README.md) · [MIT license](LICENSE)

## New to DartAtlas?

**You’re changing how a book gets saved. Which screens need a test?** Follow the bookshop example through Architecture, Screens, Flows, Data journey and Impact analysis. Each stop opens a working map and gives you a question to answer.

[Start the illustrated tour](https://github.com/E-MRE/dartatlas/blob/main/docs/first-tour.md) · [Türkçe tur](https://github.com/E-MRE/dartatlas/blob/main/docs/first-tour.tr.md) · [Download the interactive demo](https://github.com/E-MRE/dartatlas/raw/refs/heads/main/docs/bookshop.html)

Open the downloaded HTML file in a browser and choose **First tour**. No setup or account is needed to run the file. Already installed? Run `dartatlas --demo --lang en`.

The bookmark icon opens **Saved paths**. Hover over an icon or use Tab to focus it and see its label.

## Install

Use Dart 3.11 or a newer Dart 3 release. The package name is `dart_atlas` and the executable is `dartatlas`.

```sh
dart pub global activate dart_atlas
dartatlas --version
dartatlas --demo --lang en
```

If the command is missing from PATH, run `dart pub global run dart_atlas:dartatlas --demo --lang en` or add the pub cache bin directory to PATH (normally `$HOME/.pub-cache/bin` on macOS/Linux). Repeat activation to upgrade. Remove with `dart pub global deactivate dart_atlas`.

<details>
<summary>Install from a local checkout</summary>

In the DartAtlas directory, run `dart pub get` followed by `dart pub global activate --source path .`. Keep the checkout in place and reactivate if you move it.

</details>

## Map your project

Resolve the target's dependencies first with its usual Dart or Flutter toolchain. In the package directory or any subdirectory run

```sh
dartatlas
dartatlas --lang en
dartatlas /path/to/package --no-tests --no-open
dartatlas --output ./report.html --no-open
dartatlas --git --vscode
```

The CLI picks the closest ancestor with a pubspec, infers Flutter from its manifest and scans lib, bin and optionally test. Choose an individual package in a workspace. Use `--flutter` or `--no-flutter` to override hints. To scan a directory named like a subcommand, prefix it with `./`.

- The default command creates or updates `.dart_tool/dartatlas/index.html` and opens it. Rerun to refresh a snapshot. Progress goes to stderr and the path to stdout.
- Exit 2 means partial analysis. Files with errors retain file nodes only. The default output becomes `partial.html`, preserving the last complete map. An explicit output path receives the current result, including partial results. Existing unrelated files are refused.
- The viewer starts in Turkish unless you specify `--lang en`. Use **EN** or **TR** in the header to switch. This reloads the viewer, keeping the selected declaration, tab and query. A temporary exploration or playback session ends.
- The HTML contains project identifiers, relative paths, dependency information and potentially API and route paths. Keep private projects' maps private. Use the fictional bookshop for public demos.
- Try **Flows → Explore** on `BookCubit.load` in the demo. **Choose target** finds reachable paths. **Play flow** follows a possible request through the repository and service. **Impact analysis** shows upstream users.

## Advanced JSON commands

From the DartAtlas checkout run


```sh
dart run bin/dartatlas.dart scan /path/to/package > graph.json
dart run bin/dartatlas.dart impact graph.json 'Cart.add'
dart run bin/dartatlas.dart impact graph.json lib/cart.dart
dart run bin/dartatlas.dart floorplan graph.json > scan.json
```

Scan traverses lib, bin and test. Use `--no-tests` to skip test. Diagnostics go to stderr. Exit 2 means the snapshot is partial because some files have analyzer errors. These files keep their file node and error count. Their declarations are skipped. Do not store graph exports in a public repository. Names, types and relative paths can reveal private architecture.

## Read the graph

The `dart_atlas/1` snapshot has nodes and directed edges. File IDs are relative paths. Declaration IDs combine the file path, declaration offset and element kind. They are valid for one snapshot and can change when the source moves. A parent ID encodes containment. Edges point from a consumer to its dependency, with the source line on the consumer side.

Class impact also includes explicit generic type arguments such as `read<Cart>()` and `Builder<Cart>`. These dependencies do not imply a method call.

Impact walks incoming edges and returns each reachable consumer once with the edge toward the requested target. Names must be unique. Use an exact ID when a name is ambiguous. File impact follows imports. Class impact includes the class and its members. Use `Cart` for a class, `Cart()` for its unnamed constructor. A callback tear-off creates a `references` edge, distinct from a `calls` edge. Local functions have their own declaration and call targets. A missing edge does not imply safety. Dynamic dispatch, providers, generated routes, exports, test coverage and runtime configuration require additional analysis. Local variables are metadata on the containing declaration.

The low-level `floorplan` command exports files, symbols and imports for a custom architecture.json. The optional adapter below builds the architecture and HTML automatically.

## Explore the map

Open the generated HTML in a modern browser with Map.groupBy and CSS zoom. Select a node to refocus, use + to expand its branch, drag blank space to pan and use the breadcrumb or back arrow to return. Search selects a declaration by identity. Text stays in the box without filtering away related symbols. The panel icon next to **Reset** toggles the inspector while preserving the graph. The ellipsis expands long paths. Reloading resets selection.

- **Architecture** starts at the project root. Folder and file selections can switch between containment and grouped project imports. Counts refer to import sites. File paths are structural groupings and carry no inferred business meaning.
- **Screens** groups AutoRoute records by route class. Where no routes resolve, Page/Screen class names supply candidates. Evidence may follow createState, mixins, base classes and local View construction. A constructed destination may never be visited. Dynamic navigation, nested widgets and custom routing may be missed.
- **Flows** follows project-local calls, creations and method references. These branches are possible dependencies, without execution order or branch conditions. A class or folder summarizes outward edges. Optional Flutter request candidates annotate the graph. Dashed defaults depend on the calling context and stay out of impact calculations.
- **Impact analysis** walks incoming edges and retains one shortest path per consumer. Multiple references in the same declaration are grouped with source lines. A test main can contain many cases. Transitive impact does not predict a failing test or compilation error.

### Data journey

1. In the demo, open **Data journey → Guide → BookPage → rawIsbn**. Search is optional. You can combine a screen name and a value. Identifiers appear as written in the project. Search also recognizes common Turkish aliases.
2. Under **Where to?**, compare the server request, the `book_isbn` field and the reading list write. On narrow screens, use **All results** to change destinations. Paths to the same destination are grouped together.
3. **Play path** opens the map. **Code steps** opens the full evidence for the selected path. In **Code view**, filter by API, JSON or Writes and follow branches with **Choose next step**.
4. In **Code view**, use **Choose value** and **Search whole project** if needed. Search for `BookCubit.load isbn`, select the parameter and choose **Where from?** to trace it back to the original field. Toggle **Tests** to include scanned tests.

When a value can only be traced upstream, the guide offers **Trace source** and opens that direction. Directions with no evidence are disabled. A collection element is a possible match. The specific record depends on runtime data.

The analyzer connects assignments, arguments, returns, fields and transformations. Flutter scans also look for callback bindings and typed Bloc state consumers. Dashed links are inferred. Different instances of the same type, dynamic dispatch, conditions and repeated writes can yield extra or missing paths. Automatic search is bounded to 24 additional steps and a limited number of branches. Choose an intermediate step to continue. An empty result cannot rule out a flow.

The app never runs during analysis. Maps contain identifiers, paths and some literal JSON keys from `toJson` and `fromJson`. Keep private maps local. Regenerate older snapshots to enable this view.

### Choose both endpoints

In Architecture, find `BookCubit.load` and click **Set start**. Switch to Flows, find `ReadingList.save` and click **Set end**. Inspect the call through `BookCubit.remember`. **Replace start** uses the current selection. **Clear** removes the pin.

Two screens use possible navigation transitions. Code paths follow directed links and exclude folder containment. Use **Pin steps** in Explore to keep a manual prefix. An unfinished screen route starting at the pin also supplies its own prefix. Compare, replay or save up to three alternatives with distinct first branches. Static analysis may miss paths.

### Flutter triggers

Open **Screens → BookPage → Screen contents**, search for `onPressed` and play the branch to `BookCubit.load`. At the last step, open **Service paths**. **Back to route** returns to that step.

The viewer follows `onPressed`, `onTap`, `onSubmitted`, `onChanged`, BlocListener and BlocConsumer listeners, and the lifecycle methods `initState`, `didChangeDependencies` and `dispose`. Each branch is a separate possibility. Calls, function references and inferred callback bindings through constructor fields have distinct labels. The viewer flags conditional, empty and unresolved branches. It does not evaluate conditions. Dynamic assignments and custom constructors can break the chain. Depth and work limits bound traversal of large trees.

### Screen routes

In the demo, open **Screens → LibraryPage → Start route**. Select the BookPage card, then **Finish here**. Replay the sequence and try **Service paths** on the second step. **Back to route** resumes at the same step. Save before reloading or changing languages. Both Screens and Flows list saved routes alongside code paths. A missing or ambiguous transition prevents full replay.

Repeated screens are allowed. Choose a handler when several transitions share a destination. Constructing a destination is static evidence only. Branch conditions may be incompatible. Screen contents group related widgets, state, members, services and tests. Search by symbol or file. A shared component may appear under multiple screens.

Graph filters initially hide tests. They affect displayed branches, while search, evidence and saved-path verification use the entire snapshot. Generated code is recognized by filename suffix. Git filtering requires a map built with `--git`. In Architecture, use **Private** and **Public** to filter names by their leading underscore.

### Explore a code path

Select a symbol, then use **Flows**. **Explore** starts at that selection. Calls, object creations and callback references are grouped by target identity and kind. Branch search applies to this step only. Select a branch or press Right when there is exactly one exit. Filtering a fork down to one visible branch does not silently pick it. Use **Undo**, Left or the sidebar to revisit an earlier step. A repeated symbol ends the walk. **Play path** replays the path you chose, including on plain Dart projects.

**Choose target** also works without starting a walk. It lists targets reachable from the current step. Preview a path, play it, or open it in the explorer. Breadth-first searches prefer direct code evidence, then references, then inferred bindings and screen associations. Within each tier shorter paths come first. At most three paths with distinct first branches are shown. This is a navigation aid, not a proof of execution order. A missing path can reflect incomplete static analysis.

Filter targets by API, direct neighbors or methods. Compare alternatives to see where they diverge. Select **Full path** in the player for a numbered overview. Direct test links identify source references only. They do not measure coverage.

**Save path** stores an explored branch and optional note in browser local storage by project name and map location. Open **Saved paths** to compare two records, resume or replay. Unsaved walks reset on reload. Browser storage for local files varies and clearing it removes records. Keep the output location stable, including for the demo (`dartatlas --demo -o book.html`). Nothing is written to the analyzed source. Rebuild and reload to check the saved identities, signatures and edges. Only verified prefixes can reopen after a mismatch. Matching links cannot guarantee identical behavior.

Use `--git` to mark scanned files with staged, unstaged or untracked changes at scan time. Use `--vscode` to enable local editor links. The latter embeds the absolute project path in the HTML. Keep that output private.

### Guided request paths

In **Flows**, select a detected entry and press **Play flow**. The origin menu distinguishes call sites, including separate views calling the same method. Regenerate traces to retain the page associated with each call site. Older traces can still show callers. With multiple operations, choose a path and press play. Playback pauses after manual steps, when the tab becomes hidden, or on initial load with reduced motion. Use the arrow buttons or Left/Right keys, click a step, or press Escape to return. Source links select the owning declaration on the graph.

Guided API playback illustrates static Flutter request candidates. It never runs the target application or sends a request. A missing candidate leaves the ordinary graph available.

Playback starts in **Map** mode. The highlighted pair and moving dot indicate the direction of the current static link. Drag the canvas, zoom with + and − or click the percentage to fit. Switch to **Step by step** or **Full path** without changing steps. Reduced motion disables the pulse and camera animation.

## Optional Floorplan export

Use a trusted local copy of [Floorplan 0.11.0](https://github.com/haydenschmitty/floorplan/tree/v0.11.0). The adapter invokes its builder. Set FLOORPLAN_SKILL to the directory containing scripts/build.mjs and assets/page-safety.mjs.

```sh
mkdir -p .dartatlas
dart run bin/dartatlas.dart scan /path/to/package --flutter > .dartatlas/graph.json
dart run bin/dartatlas.dart traces .dartatlas/graph.json > .dartatlas/traces.json
node tool/map.mjs .dartatlas/graph.json .dartatlas/traces.json "$FLOORPLAN_SKILL" .dartatlas/export
```

The export generates a native index and separate Floorplan pages. Open a request candidate from Flows to follow its external link. Without candidates, the import map is linked from Architecture. The viewer template customizations are version-specific.

The `--flutter` option adds evidence to the snapshot. It can include relative endpoint and route paths. Keep snapshots, traces and HTML private. Only combine files from the same scan. The adapter does not send application requests.

### What counts as a match

- A view-like class or screen calls a Cubit. The analyzer resolves member references. Constructor links can lead back to a page or AutoRoute registration.
- A field initialized with a null-coalescing default selects a possible implementation. The trace follows up to four such calls. The first override is checked against observed named arguments. A missing constructor site is shown as uncertain.
- A named endpoint argument leads to a relative path or a template on an Endpoints class. A service lookup and a single matching registration lead to a RequestType verb. This convention covers a subset of Flutter applications.
- Static links in the snapshot stay independent of these inferred paths. Multiple runtime registrations, factories, overrides, callbacks and other HTTP libraries can produce gaps or false matches. The test block lists direct references, not coverage.
- With no matching traces the adapter builds an import map grouped by source directory. This does not prove the absence of network requests.

## Check changes

Node 22+ is used for the viewer test suite and optional legacy export only.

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
