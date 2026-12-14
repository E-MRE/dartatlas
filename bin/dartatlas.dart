import 'dart:io';
import 'dart:convert';
import 'package:dart_atlas/dart_atlas.dart';

const usage = '''dartatlas scan [project] [--no-tests] [--flutter] > graph.json
dartatlas impact graph.json <file-or-symbol-id>
dartatlas traces graph.json
dartatlas floorplan graph.json''';
Future<void> main(List<String> args) async {
  try {
    if (args.isEmpty || args.first == '--help') {
      stdout.writeln(usage);
      return;
    }
    if (args.first == 'scan') {
      final paths = args
          .skip(1)
          .where((s) => s != '--no-tests' && s != '--flutter')
          .toList();
      if (paths.length > 1 || paths.any((p) => p.startsWith('-')))
        throw FormatException(usage);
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
          graph['edges'] is! List)
        throw FormatException('Expected a dart_atlas/1 snapshot');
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
  } on FormatException catch (e) {
    stderr.writeln(e.message);
    exitCode = 64;
  } on FileSystemException catch (e) {
    stderr.writeln(e);
    exitCode = 1;
  }
}
