import 'dart:io';
import 'package:dart_atlas/dart_atlas.dart';
import 'package:test/test.dart';

void main() {
  test(
    'keeps callbacks local to their construction and guards calls',
    () async {
      final root = Directory.systemTemp.createTempSync('atlas_events_');
      addTearDown(() => root.deleteSync(recursive: true));
      File('${root.path}/pubspec.yaml').writeAsStringSync('name: events\n');
      Directory('${root.path}/lib').createSync();
      File('${root.path}/lib/page.dart').writeAsStringSync(r'''
class Button {
 final void Function()? futurePressed;
 Button({this.futurePressed});
 void build(bool busy){ ButtonView(onPressed: busy ? (){} : ()=>futurePressed?.call()); }
}
class ButtonView { ButtonView({void Function()? onPressed, void Function()? onChanged, void Function()? onSubmitted, void Function()? onTap}); }
class BlocListener { BlocListener({void Function()? listener}); }
class FormPage {
 void save(){}
 void clear(){}
 void initState(){save();}
 void didChangeDependencies(){}
 void dispose(){clear();}
 void build(bool ok){
   Button(futurePressed: save); Button(futurePressed: clear);
   ButtonView(onChanged: (){if(ok)save();},onSubmitted:null,onTap:(){});
   BlocListener(listener: clear);
 }
}
''');
      final graph = await scan(root, flutter: true);
      final hints = (graph['flutterHints'] as List).cast<Row>();
      final sites = hints.where((h) => h['kind'] == 'site');
      final bindings = sites.expand((h) => (h['bindings'] as List).cast<Row>());
      List events(String key) =>
          bindings.singleWhere((b) => b['name'] == key)['events'];
      expect(events('onPressed').map((e) => e['kind']), ['empty', 'call']);
      expect(
        events('onPressed').last['target'],
        bindings.firstWhere((b) => b['name'] == 'futurePressed')['target'],
      );
      expect(events('onChanged').single['conditional'], true);
      for (final key in ['onSubmitted', 'onTap']) {
        expect(events(key).single['kind'], 'empty');
      }
      expect(events('listener').single['kind'], 'reference');
      expect(
        bindings
            .where((b) => b['name'] == 'futurePressed')
            .map((b) => b['events'].single['target'])
            .toSet()
            .length,
        2,
      );
      expect(hints.where((h) => h['lifecycle'] == true).length, 3);
    },
  );
}
