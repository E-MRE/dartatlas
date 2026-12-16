import 'dart:io';
import 'dart:convert';

import 'package:args/args.dart';
import 'package:dart_atlas/dart_atlas.dart';
import 'package:dart_atlas/src/project.dart';
import 'package:dart_atlas/src/viewer.dart';
import 'package:path/path.dart' as p;
import 'package:yaml/yaml.dart';

final options = ArgParser()
  ..addFlag(
    'git',
    negatable: false,
    help: 'Mark staged, unstaged and new files / Git değişikliklerini işaretle',
  )
  ..addFlag(
    'vscode',
    negatable: false,
    help:
        'Include absolute local paths for VS Code / VS Code için yerel tam yolu ekle',
  )
  ..addFlag(
    'open',
    defaultsTo: true,
    help: 'Open the generated map in the browser / Tarayıcıda aç',
  )
  ..addFlag(
    'tests',
    defaultsTo: true,
    help: 'Include test/ / Testleri dahil et',
  )
  ..addOption(
    'lang',
    allowed: ['tr', 'en'],
    defaultsTo: 'tr',
    help: 'Language / Dil',
  )
  ..addOption(
    'output',
    abbr: 'o',
    valueHelp: 'file.html',
    help: 'Output file / Çıktı dosyası',
  )
  ..addFlag(
    'demo',
    negatable: false,
    help: 'Map the included bookshop / Kitapçı örneğini aç',
  )
  ..addFlag('help', abbr: 'h', negatable: false)
  ..addFlag(
    'flutter',
    defaultsTo: null,
    help: 'Override Flutter detection / Flutter algılamasını değiştir',
  )
  ..addFlag('version', negatable: false);

Future<void> generate(List<String> args) async {
  final config = options.parse(args);
  if (config.flag('help')) {
    stdout.writeln(
      'dartatlas [directory] [options]\n\n${options.usage}\n\n$usage',
    );
    return;
  }
  if (config.flag('version')) {
    stdout.writeln('DartAtlas ${manifest(await atlasRoot())["version"]}');
    return;
  }
  final lang = config.option('lang')!;
  String msg(String tr, String en) => lang == 'en' ? en : tr;
  final demo = config.flag('demo');
  if (config.rest.length > 1 || (demo && config.rest.isNotEmpty)) {
    throw FormatException('dartatlas [directory] [options]');
  }
  final root = demo
      ? Directory(p.join((await atlasRoot()).path, 'example'))
      : findRoot(Directory(config.rest.firstOrNull ?? '.'));
  if (root == null) {
    throw FormatException(
      msg(
        'Bu dizinde veya üst dizinlerde pubspec.yaml bulunamadı.',
        'No pubspec.yaml in this directory or its parents.',
      ),
    );
  }
  final spec = manifest(root);
  final name = spec['name']?.toString() ?? p.basename(root.path);
  final flutter = (config['flutter'] as bool?) ?? (demo || usesFlutter(spec));
  final sdk = demo
      ? 'Dart · Demo'
      : flutter
      ? 'Flutter'
      : 'Dart';
  final dest = config.option('output');
  if (dest != null && p.extension(dest).toLowerCase() != '.html') {
    throw FormatException(
      msg('Çıktı .html uzantılı olmalı.', 'Output must end in .html.'),
    );
  }
  stderr.writeln('[1/3] $name · $sdk · ${root.path}');
  final tool = Directory(p.join(root.path, '.dart_tool'));
  if (!demo &&
      !File(p.join(tool.path, 'package_config.json')).existsSync() &&
      spec['resolution'] != 'workspace') {
    final command = '${sdk.toLowerCase()} pub get';
    stderr.writeln(
      msg(
        'Paket ayarları yok. Tam sonuçlar için önce $command çalıştır.',
        'Missing package configuration. Run $command if results are incomplete.',
      ),
    );
  }
  stderr.writeln(
    '[2/3] ${msg("Kaynak dosyaları inceleniyor…", "Analyzing sources…")}',
  );
  final graph = await scan(root, flutter: flutter, tests: config.flag('tests'));
  final files = (graph['nodes'] as List).where((n) => n['kind'] == 'file');
  final errors = files.where((n) => n['errors'] != 0).length;
  if (errors > 0) {
    exitCode = 2;
    stderr.writeln(
      msg(
        '$errors dosyada analiz hatası var. Harita eksik.',
        'Analysis errors in $errors file(s). Map is partial.',
      ),
    );
  }
  stderr.writeln(
    '[3/3] ${files.length} ${msg("dosya · Harita hazırlanıyor…", "files · Building map…")}',
  );
  final output = File(
    dest ??
        (demo
            ? p.join(
                Directory.systemTemp.createTempSync('dartatlas-').path,
                'index.html',
              )
            : p.join(
                tool.path,
                'dartatlas',
                errors == 0 ? 'index.html' : 'partial.html',
              )),
  ).absolute;
  final changed = config.flag('git') ? await changedPaths(root) : null;
  if (config.flag('git') && changed == null) {
    stderr.writeln(msg('Git bilgisi alınamadı.', 'Git status unavailable.'));
  }
  writeMap(
    output,
    await renderMap(
      graph,
      name,
      lang,
      demo: demo,
      changed: changed,
      editorRoot: config.flag('vscode') ? root.absolute.uri.toString() : null,
    ),
  );
  stdout.writeln(output.path);
  if (config.flag('open') && !await openMap(output)) {
    stderr.writeln(
      msg(
        'Tarayıcı açılamadı. HTML dosyasını elle açabilirsin.',
        'Browser unavailable. Open the HTML file manually.',
      ),
    );
  }
}

const usage = '''dartatlas scan [project] [--no-tests] [--flutter] > graph.json
dartatlas impact graph.json <file-or-symbol-id>
dartatlas traces graph.json
dartatlas floorplan graph.json''';
Future<void> main(List<String> args) async {
  try {
    if (args.isEmpty ||
        !['scan', 'impact', 'traces', 'floorplan'].contains(args.first)) {
      await generate(args);
      return;
    }
    if (args.first == 'scan') {
      final paths = args
          .skip(1)
          .where((s) => s != '--no-tests' && s != '--flutter')
          .toList();
      if (paths.length > 1 || paths.any((p) => p.startsWith('-'))) {
        throw FormatException(usage);
      }
      final graph = await scan(
        Directory(paths.firstOrNull ?? '.'),
        flutter: args.contains('--flutter'),
        tests: !args.contains('--no-tests'),
      );
      final files = (graph['nodes'] as List).where((x) => x['kind'] == 'file');
      final skipped = files.where((x) => x['errors'] != 0).length;
      stderr.writeln(
        '${files.length} files, $skipped with errors, ${graph["nodes"].length} nodes, ${graph["edges"].length} edges',
      );
      if (skipped > 0) exitCode = 2;
      stdout.writeln(encode(graph));
      return;
    }
    if (args.length == 3 && args.first == 'impact' ||
        args.length == 2 && ['floorplan', 'traces'].contains(args.first)) {
      final graph = jsonDecode(File(args[1]).readAsStringSync());
      if (graph is! Row ||
          graph['schema'] != 'dart_atlas/1' ||
          graph['nodes'] is! List ||
          graph['edges'] is! List) {
        throw FormatException('Expected a dart_atlas/1 snapshot');
      }
      stdout.writeln(
        encode(
          args.first == 'impact'
              ? impact(graph, args[2])
              : args.first == 'traces'
              ? flutterTraces(graph)
              : floorplan(graph),
        ),
      );
      return;
    }
    throw FormatException(usage);
  } on YamlException catch (e) {
    stderr.writeln(e);
    exitCode = 64;
  } on FormatException catch (e) {
    stderr.writeln(e.message);
    exitCode = 64;
  } on FileSystemException catch (e) {
    stderr.writeln(e);
    exitCode = 1;
  }
}
