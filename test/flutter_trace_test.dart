import 'dart:io';
import 'package:dart_atlas/dart_atlas.dart';
import 'package:test/test.dart';

// Minimal declarations exercising the conventions without installing Flutter.
const sample = r'''
enum RequestType { POST }
class Injector {
 T get<T>() => throw UnimplementedError();
 void register<T>(T Function() factory) {}
}
final container=Injector();
abstract class Client { void send({required String endpoint}); }
void transport({required RequestType method}) {}
class Network implements Client {
 void send({required String endpoint}){ transport(method:RequestType.POST); }
}
void setup(){ container.register<Client>(()=>Network()); }
Client get api=>container.get<Client>();
class ItemEndpoints {String item(String id)=>'items/v1/$id';}
abstract class Repository {void read();}
class Remote implements Repository {
 final Client client;
 Remote({Client? client}):client=client??api;
 void read(){client.send(endpoint:ItemEndpoints().item('hidden')); }
}
class ItemCubit {
 final Repository _repo;
 ItemCubit({Repository? repo}):_repo=repo??Remote();
 void load(){_repo.read();}
}
class ItemPage {
 void build(){ItemCubit().load();}
}
class AutoRoute {AutoRoute({required String path,required Object page});}
class ItemRoute {static final page=ItemPage();}
final route=AutoRoute(path:'/items',page:ItemRoute.page);
''';

void main() {
  late Row graph;
  setUpAll(() async {
    final root = Directory.systemTemp.createTempSync('atlas_fixture_');
    try {
      File('${root.path}/pubspec.yaml').writeAsStringSync('name: fixture\n');
      Directory('${root.path}/lib').createSync();
      File('${root.path}/lib/page.dart').writeAsStringSync(sample);
      graph = await scan(root, flutter: true);
    } finally {
      root.deleteSync(recursive: true);
    }
  });
  test('resolves the default path and redacts dynamic arguments', () {
    final before = encode(graph['edges']);
    final t = flutterTraces(graph).single;
    expect(t['path'], '/items/v1/{id}');
    expect(t['verb'], 'POST');
    expect(t['ui'].first['value'], '/items');
    expect(t['origins'].first['path'].first['value'], '/items');
    expect(t['origins'].first['call']['to'], t['entry']);
    expect(t['constructors'], hasLength(1));
    expect(encode(graph), isNot(contains('hidden')));
    expect(encode(graph['edges']), before);
  });
  test('missing and ambiguous registrations yield no inferred requests', () {
    final hints = (graph['flutterHints'] as List).cast<Row>();
    final reg = hints.singleWhere((x) => x['kind'] == 'registration');
    expect(
      flutterTraces({
        ...graph,
        'flutterHints': [...hints, reg],
      }),
      isEmpty,
    );
    expect(
      flutterTraces({
        ...graph,
        'flutterHints': hints.where((x) => x != reg).toList(),
      }),
      isEmpty,
    );
  });
  test('explicit repository injection prevents assuming a default', () {
    final hints = (graph['flutterHints'] as List).cast<Row>();
    final id = graph['nodes'].singleWhere(
      (x) => x['kind'] == 'class' && x['name'] == 'ItemCubit',
    )['id'];
    expect(
      flutterTraces({
        ...graph,
        'flutterHints': [
          for (final x in hints)
            if (x['kind'] == 'creation' && x['type'] == id)
              {
                ...x,
                'args': ['repo'],
              }
            else
              x,
        ],
      }),
      isEmpty,
    );
  });
  test('requires an opted-in scan', () {
    expect(() => flutterTraces({}), throwsFormatException);
  });
}
