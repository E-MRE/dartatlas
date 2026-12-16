import 'dart:io';
import 'package:path/path.dart' as p;
import 'package:yaml/yaml.dart';

Directory? findRoot(Directory start) {
  var dir = Directory(start.resolveSymbolicLinksSync());
  while (true) {
    if (File(p.join(dir.path, 'pubspec.yaml')).existsSync()) return dir;
    if (dir.parent.path == dir.path) return null;
    dir = dir.parent;
  }
}

YamlMap manifest(Directory root) {
  final file = File(p.join(root.path, 'pubspec.yaml'));
  final yaml = loadYaml(file.readAsStringSync(), sourceUrl: file.uri);
  if (yaml is! YamlMap) throw FormatException('Invalid pubspec.yaml');
  return yaml;
}

bool usesFlutter(YamlMap spec) {
  final env = spec['environment'];
  if (spec['flutter'] is Map || (env is Map && env.containsKey('flutter'))) {
    return true;
  }
  for (final key in ['dependencies', 'dev_dependencies']) {
    final deps = spec[key];
    if (deps is Map &&
        (deps.containsKey('flutter') ||
            deps.values.any((v) => v is Map && v['sdk'] == 'flutter'))) {
      return true;
    }
  }
  return false;
}
