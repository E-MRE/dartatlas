import 'dart:convert';
import 'dart:io';
import 'package:dart_atlas/dart_atlas.dart';
import 'package:dart_atlas/src/project.dart';
import 'package:dart_atlas/src/viewer.dart';
import 'package:path/path.dart' as p;
import 'package:test/test.dart';

void main() {
  late Directory root;
  late Directory lib;
  late File spec;
  setUp(() {
    root = Directory.systemTemp.createTempSync('atlas viewer ');
    lib = Directory(p.join(root.path, 'lib'))..createSync();
    spec = File(p.join(root.path, 'pubspec.yaml'))
      ..writeAsStringSync('name: store\n');
  });
  tearDown(() => root.deleteSync(recursive: true));

  test('Git is package-relative and editor paths are opt-in', () async {
    Future<void> git(List<String> args) async {
      final r = await Process.run('git', args, workingDirectory: root.path);
      expect(r.exitCode, 0, reason: r.stderr.toString());
    }

    await git(['init', '-q']);
    File(p.join(lib.path, 'a b.dart')).writeAsStringSync('void f() {}');
    await git(['add', 'lib']);
    File(p.join(lib.path, 'new.dart')).writeAsStringSync('void g() {}');
    expect(await changedPaths(lib), unorderedEquals(['a b.dart', 'new.dart']));
    final graph = await scan(root);
    final plain = await renderMap(graph, 'store', 'tr');
    expect(plain, isNot(contains(root.uri.toString())));
    final html = await renderMap(
      graph,
      'store',
      'tr',
      editorRoot: root.uri.toString(),
      changed: await changedPaths(root),
    );
    expect(html, contains(root.uri.toString()));
    expect(html, contains('"changed":["lib/a b.dart","lib/new.dart"]'));
  });

  test('closest package wins, including nested projects', () {
    expect(findRoot(lib)!.path, root.resolveSymbolicLinksSync());
    File(p.join(lib.path, 'pubspec.yaml')).writeAsStringSync('name: other');
    expect(findRoot(lib)!.path, lib.resolveSymbolicLinksSync());
  });

  test('Flutter SDK detection inspects YAML, not comments or names', () {
    spec.writeAsStringSync('name: flutter_store # flutter: sdk\n');
    expect(usesFlutter(manifest(root)), isFalse);
    for (final value in [
      'dependencies: {flutter: {sdk: flutter}}',
      'dev_dependencies:\n  flutter_test:\n    sdk: flutter',
      'environment: {flutter: ">=3.0.0"}',
    ]) {
      spec.writeAsStringSync(value);
      expect(usesFlutter(manifest(root)), isTrue, reason: value);
    }
  });

  test(
    'map data stays inert and excludes source text and local paths',
    () async {
      File(
        p.join(lib.path, 'a.dart'),
      ).writeAsStringSync("String title() => 'private literal';");
      const name = r'</script><script>throw 1</script>$&';
      final html = await renderMap(await scan(root), name, 'en');
      expect(html, contains('lang="en"'));
      expect(html, contains('MIT License'));
      expect(html, isNot(contains(name)));
      expect(html, isNot(contains('private literal')));
      expect(html, isNot(contains(root.path)));
      expect(html, isNot(contains('__APP__')));
      expect(html, isNot(contains('export function dashboard')));
      final data = jsonDecode(
        html.split('id="data">')[1].split('</script>').first,
      );
      expect(data['project'], name);
      expect(data['traces'], isEmpty);
    },
  );

  test('bookshop lessons are opt-in and bundled without local paths', () async {
    final example = Directory(p.join((await atlasRoot()).path, 'example'));
    final graph = await scan(example, flutter: true);
    final normal = await renderMap(graph, 'atlas_bookshop', 'tr');
    expect(normal, isNot(contains('bookshopTour')));
    final demo = await renderMap(graph, 'atlas_bookshop', 'en', demo: true);
    expect(demo, contains('bookshopTour'));
    expect(demo, contains('First tour'));
    expect(demo, contains('İlk tur'));
    expect(demo, isNot(contains(example.path)));
    expect(demo, isNot(contains('__APP__')));
  });

  test('updates only DartAtlas maps', () {
    final out = File(p.join(root.path, 'report.html'));
    writeMap(out, '$signature A');
    writeMap(out, '$signature B');
    expect(out.readAsStringSync(), '$signature B');
    out.writeAsStringSync('other document');
    expect(
      () => writeMap(out, '$signature C'),
      throwsA(isA<FileSystemException>()),
    );
    expect(out.readAsStringSync(), 'other document');
  });

  test(
    'CLI finds root from lib and keeps last good map after partial scan',
    () async {
      final base = await atlasRoot();
      Future<ProcessResult> run() => Process.run(Platform.resolvedExecutable, [
        '--packages=${p.join(base.path, '.dart_tool', 'package_config.json')}',
        p.join(base.path, 'bin', 'dartatlas.dart'),
        '--no-open',
        '--lang',
        'en',
      ], workingDirectory: lib.path);
      final src = File(p.join(lib.path, 'a.dart'))
        ..writeAsStringSync('void run() {}');
      final first = await run();
      expect(first.exitCode, 0, reason: first.stderr.toString());
      final out = File(first.stdout.toString().trim());
      expect(p.basename(out.path), 'index.html');
      final before = out.readAsStringSync();
      src.writeAsStringSync('void run() { missing(); }');
      final second = await run();
      expect(second.exitCode, 2, reason: second.stderr.toString());
      expect(p.basename(second.stdout.toString().trim()), 'partial.html');
      expect(out.readAsStringSync(), before);
    },
    timeout: const Timeout(Duration(minutes: 2)),
  );
}
