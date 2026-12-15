import 'dart:io';
import 'package:dart_atlas/dart_atlas.dart';
import 'package:test/test.dart';

void main() {
  test(
    'keeps argument frames, return sites, JSON keys and redacts values',
    () async {
      final dir = Directory.systemTemp.createTempSync('atlas_value_');
      addTearDown(() => dir.deleteSync(recursive: true));
      File(
        '${dir.path}/pubspec.yaml',
      ).writeAsStringSync('name: values_fixture\n');
      Directory('${dir.path}/lib').createSync();
      File('${dir.path}/lib/main.dart').writeAsStringSync(r'''
String clean(String raw) => raw.trim();
class Request {
  final String name;
  Request({required this.name});
  Map<String,String> toJson()=>{'userName': name};
}
void run(String a,String b){
  final x=clean(a),y=clean(b);
  Request(name:x).toJson();
  print(y);
  clean('PRIVATE_SENTINEL');
}
''');
      final graph = await scan(dir);
      expect(encode(graph), isNot(contains('PRIVATE_SENTINEL')));
      final values = graph['values'];
      final links = values['links'] as List;
      final points = values['points'] as List;
      expect(points.any((p) => p[1] == 'userName' && p[2] == 'json'), isTrue);
      final frames = links
          .where(
            (e) => e[2] == 'argument' && ['a', 'b'].contains(points[e[0]][1]),
          )
          .map((e) => e[5])
          .toSet();
      expect(frames.length, 2);
      for (final frame in frames) {
        expect(links.any((e) => e[2] == 'result' && e[5] == -frame), isTrue);
      }
    },
  );
  test(
    'tracks reassignment, model keys, callbacks and typed Bloc state',
    () async {
      final dir = Directory.systemTemp.createTempSync('atlas_values_flutter_');
      addTearDown(() => dir.deleteSync(recursive: true));
      File('${dir.path}/pubspec.yaml').writeAsStringSync('name: app\n');
      Directory('${dir.path}/lib').createSync();
      File('${dir.path}/lib/page.dart').writeAsStringSync(r'''
class Text {Text(String value);}
class BlocBuilder<B,S>{BlocBuilder({required Text Function(Object,S) builder});}
class A {
 void emit(String value){}
 void update(String input){emit(input);}
}
class B {void emit(String value){} void update(String other){emit(other);}}
class Form {
 final void Function(String) send;
 Form({required this.send});
 void submit(String input){send(input);}
}
class Payload {
 final String name;
 Payload(this.name);
 factory Payload.fromJson(Map<String,String> json)=>Payload(json['display_name']!);
}
void render(String initial,String replacement){
 var current=initial;
 current=replacement;
 final chosen=current;
 Form(send:A().update).submit(chosen);
 BlocBuilder<A,String>(builder:(_,state)=>Text(state));
}
''');
      final graph = await scan(dir, flutter: true);
      final values = graph['values'];
      final points = values['points'] as List;
      final links = values['links'] as List;
      final names = {for (final n in graph['nodes']) n['id']: n['name']};
      expect(
        points.any((p) => p[1] == 'display_name' && p[2] == 'json'),
        isTrue,
      );
      expect(links.where((e) => e[2] == 'state').length, 1);
      expect(links.any((e) => e[2] == 'display'), isTrue);
      expect(
        links.any(
          (e) => e[2] == 'callback' && names[points[e[1]][0]] == 'update',
        ),
        isTrue,
      );
      final chosen = links.singleWhere((e) => points[e[1]][1] == 'chosen')[0];
      expect(links.where((e) => e[1] == chosen).map((e) => points[e[0]][1]), [
        'replacement',
      ]);
    },
  );

  test(
    'tracks field writes and elements returned through an iterable extension',
    () async {
      final dir = Directory.systemTemp.createTempSync('atlas_orders_');
      addTearDown(() => dir.deleteSync(recursive: true));
      File('${dir.path}/pubspec.yaml').writeAsStringSync('name: orders_app\n');
      Directory('${dir.path}/lib').createSync();
      File('${dir.path}/lib/page.dart').writeAsStringSync(r'''
extension Pick<T> on Iterable<T>? {
  T? choose(bool Function(T) accept) {
    for (final item in this!) {
      if (accept(item)) return item;
    }
    return null;
  }
  int constant() => 42;
}
class Order { final int amount; Order(this.amount); }
class Page {
  int? initial;
  void setup(Order source) { initial = source.amount; }
  Order? lookup(List<Order> orders) {
    final found = orders.choose((e) => e.amount == initial);
    final unrelated = orders.constant();
    return found;
  }
}
''');
      final graph = await scan(dir);
      final points = graph['values']['points'] as List;
      final links = graph['values']['links'] as List;
      final edges = [
        for (final e in links) '${points[e[0]][1]} > ${points[e[1]][1]}',
      ];
      expect(edges, contains('source.amount > initial'));
      expect(
        edges,
        containsAll([
          'orders > this',
          'this > item',
          'item > choose',
          'choose > found',
        ]),
      );
      expect(edges, isNot(contains('orders > constant')));
    },
  );
}
