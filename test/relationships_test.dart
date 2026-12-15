import 'dart:io';
import 'package:dart_atlas/dart_atlas.dart';
import 'package:test/test.dart';

void main() {
  late Row graph;
  late List<String> links;
  setUpAll(() async {
    final dir = Directory.systemTemp.createTempSync('atlas_links_');
    try {
      File('${dir.path}/pubspec.yaml').writeAsStringSync('name: fixture\n');
      Directory('${dir.path}/lib').createSync();
      File('${dir.path}/lib/cart.dart').writeAsStringSync("""
class Cart {
 int count=0;
 void add(){count++;}
 int get total => count;
}
void dispatch(Cart cart) {cart.add();cart.add();}
void checkout(){dispatch(Cart());}
void Function() later(Cart cart)=>cart.add;
void dynamicCall(dynamic cart)=>cart.add();
void outer(){void inner(){checkout();}inner();}
T read<T>() => throw UnimplementedError();
class Builder<T> {}
void lookup() {read<Cart>(); Builder<Cart>();}
void unrelated() {read<String>();}
class Item {Item.named();}
class Product extends Item {Product():super.named();void use(){}}
void buy(){Product();}
void consume(Product p){p.use();}
class Price {Price operator +(Price other)=>other;}
Price sum(Price a, Price b)=>a+b;
""");
      graph = await scan(dir);
      final names = {for (final n in graph['nodes']) n['id']: n['name']};
      links = [
        for (final e in graph['edges'])
          "${names[e['from']]} ${e['kind']} ${names[e['to']]}",
      ];
    } finally {
      dir.deleteSync(recursive: true);
    }
  });
  test(
    'preserves repeated sites, constructors and local function ownership',
    () {
      expect(links.where((x) => x == 'dispatch calls add'), hasLength(2));
      expect(
        links,
        containsAll([
          'checkout creates Cart',
          'outer calls inner',
          'inner calls checkout',
        ]),
      );
      expect(links, isNot(contains('outer calls checkout')));
    },
  );
  test(
    'compound field access reads and writes, dynamic calls stay unresolved',
    () {
      expect(
        links,
        containsAll([
          'add reads count',
          'add writes count',
          'total reads count',
        ]),
      );
      expect(links.where((x) => x.startsWith('dynamicCall ')), isEmpty);
    },
  );
  test('a tear-off is a reference, not a call', () {
    expect(links, contains('later references add'));
    expect(links, isNot(contains('later calls add')));
  });
  test('resolves overloaded operators and explicit super constructors', () {
    expect(links, contains('sum calls +'));
    expect(
      links.any((x) => x.contains(' calls ') && x.endsWith('named')),
      isTrue,
    );
  });
  test('generic reads and builders affect a class without invoking it', () {
    expect(links.where((x) => x == 'lookup typeArgument Cart'), hasLength(2));
    expect(links, isNot(contains('lookup calls Cart')));
    final hits = impact(graph, 'Cart').map((h) => h['node']['name']);
    expect(hits.where((name) => name == 'lookup'), hasLength(1));
    expect(hits, isNot(contains('unrelated')));
  });
  test('bare class and explicit constructor have distinct impact', () {
    expect(
      impact(graph, 'Product').map((h) => h['node']['name']),
      unorderedEquals(['consume', 'buy']),
    );
    expect(impact(graph, 'Product()').single['node']['name'], 'buy');
  });
  test('class impact includes members and consumers only once', () {
    final hits = impact(graph, 'Cart').map((h) => h['node']['name']);
    expect(hits, containsAll(['dispatch', 'checkout', 'later']));
    expect(hits.where((name) => name == 'dispatch'), hasLength(1));
    expect(hits, isNot(contains('add')));
  });

  test(
    'breaking an API invalidates the predicted direct sites, not every transitive consumer',
    () async {
      final dir = Directory.systemTemp.createTempSync('atlas_probe_');
      addTearDown(() => dir.deleteSync(recursive: true));
      File('${dir.path}/pubspec.yaml').writeAsStringSync('name: probe\n');
      Directory('${dir.path}/lib').createSync();
      void write(String file, String source) =>
          File('${dir.path}/lib/$file.dart').writeAsStringSync(source);
      write('api', 'class Store {void save(){}}');
      write('direct', "import 'api.dart'; void persist(Store s){s.save();}");
      write(
        'callback',
        "import 'api.dart'; void Function() later(Store s)=>s.save;",
      );
      write(
        'indirect',
        "import 'api.dart'; import 'direct.dart'; void submit(Store s)=>persist(s);",
      );
      write(
        'unrelated',
        "class Other {void save(){}} void use(Other o)=>o.save();",
      );
      Set<String> invalid(Row graph) => {
        for (final n in graph['nodes'])
          if (n['kind'] == 'file' && n['errors'] > 0) n['file'],
      };
      final before = await scan(dir);
      expect(invalid(before), isEmpty);
      final hits = impact(before, 'Store.save');
      final target = before['nodes'].singleWhere(
        (n) => n['kind'] == 'method' && n['file'] == 'lib/api.dart',
      )['id'];
      final direct = {
        for (final h in hits)
          if (h['via']['to'] == target) h['node']['file'],
      };
      expect(direct, {'lib/direct.dart', 'lib/callback.dart'});
      expect(
        hits.map((h) => h['node']['name']),
        unorderedEquals(['persist', 'later', 'submit']),
      );
      write('api', 'class Store {void save(int value){}}');
      expect(invalid(await scan(dir)), direct);
    },
  );
}
