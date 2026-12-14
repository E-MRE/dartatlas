import 'dart:io';
import 'package:dart_atlas/dart_atlas.dart';
import 'package:test/test.dart';

void main() {
  late Directory dir;
  late Row graph;
  late List<Row> nodes;
  late List<Row> edges;
  Row node(String name, [String? parent]) => nodes.singleWhere(
    (x) =>
        x['name'] == name &&
        (parent == null || x['parent'] == node(parent)['id']),
  );
  setUpAll(() async {
    dir = Directory.systemTemp.createTempSync('atlas_test_');
    File('${dir.path}/pubspec.yaml').writeAsStringSync('name: sample\n');
    Directory('${dir.path}/lib').createSync();
    File('${dir.path}/lib/a.dart').writeAsStringSync("""
class A {
 int x=0,y=1;
 void save(String value){final n=value.length;x=n;}
}
class B {void save(String value){}}
""");
    File('${dir.path}/lib/b.dart').writeAsStringSync("""
import 'a.dart';
void dispatch(A a){a.save('PRIVATE_SENTINEL');}
void entry(A a){dispatch(a);}
void read(B b){b.save('other');}
""");
    graph = await scan(dir);
    nodes = (graph['nodes'] as List).cast<Row>();
    edges = (graph['edges'] as List).cast<Row>();
  });
  tearDownAll(() => dir.deleteSync(recursive: true));
  test('resolves targets by declaration, including callers of callers', () {
    final hits = impact(graph, node('save', 'A')['id']);
    expect(hits.map((h) => h['node']['name']), ['dispatch', 'entry']);
    expect(
      impact(graph, node('save', 'B')['id']).single['node']['name'],
      'read',
    );
  });
  test('captures all fields, types and local declarations', () {
    expect(node('x')['type'], 'int');
    expect(node('y')['type'], 'int');
    expect(node('save', 'A')['locals'].single['name'], 'n');
    expect(node('save', 'A')['parameters'].single['type'], 'String');
    expect(
      edges.any((x) => x['to'] == node('x')['id'] && x['kind'] == 'writes'),
      isTrue,
    );
  });
  test('uses relative identifiers and omits literal values', () {
    expect(encode(graph), isNot(contains('PRIVATE_SENTINEL')));
    expect(encode(graph), isNot(contains(dir.path)));
  });
  test('qualified search rejects ambiguous bare names', () {
    expect(() => impact(graph, 'save'), throwsFormatException);
    expect(impact(graph, 'A.save'), hasLength(2));
  });
  test('file imports survive conversion', () {
    expect(impact(graph, 'lib/a.dart').single['node']['id'], 'lib/b.dart');
    expect(floorplan(graph)['edges'].single['to'], 'lib/a.dart');
  });
  test('cycles terminate and unknown ids fail', () {
    final g = {
      'nodes': [
        {'id': 'a'},
        {'id': 'b'},
      ],
      'edges': [
        {'from': 'a', 'to': 'b'},
        {'from': 'b', 'to': 'a'},
      ],
    };
    expect(impact(g, 'a'), hasLength(1));
    expect(() => impact(g, 'c'), throwsFormatException);
  });

  test('reports files with errors and skips their declarations', () async {
    final bad = File('${dir.path}/lib/bad.dart');
    bad.writeAsStringSync('MissingType invalidMember() => throw 1;');
    final snapshot = await scan(dir);
    expect(
      snapshot['nodes'].singleWhere((n) => n['id'] == 'lib/bad.dart')['errors'],
      greaterThan(0),
    );
    expect(snapshot['nodes'].any((n) => n['name'] == 'invalidMember'), isFalse);
  });
  test('package imports resolve and tests can be excluded', () async {
    final pkg = Directory.systemTemp.createTempSync('atlas_pkg_');
    addTearDown(() => pkg.deleteSync(recursive: true));
    for (final path in ['lib', 'test', '.dart_tool']) {
      Directory('${pkg.path}/$path').createSync();
    }
    File('${pkg.path}/pubspec.yaml').writeAsStringSync('name: fixture\n');
    File('${pkg.path}/.dart_tool/package_config.json').writeAsStringSync(
      encode({
        'configVersion': 2,
        'packages': [
          {
            'name': 'fixture',
            'rootUri': '../',
            'packageUri': 'lib/',
            'languageVersion': '3.10',
          },
        ],
      }),
    );
    File('${pkg.path}/lib/value.dart').writeAsStringSync('int answer()=>42;');
    File('${pkg.path}/test/value_test.dart').writeAsStringSync(
      "import 'package:fixture/value.dart'; void main(){answer();}",
    );
    expect(impact(await scan(pkg), 'answer').single['node']['name'], 'main');
    expect(impact(await scan(pkg, tests: false), 'answer'), isEmpty);
  });
}
