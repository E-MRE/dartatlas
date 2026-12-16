part of '../dart_atlas.dart';

/// Conservative candidates only. No inferred link is inserted in the call graph.
List<Row> flutterTraces(Row graph) {
  if (graph['flutterHints'] == null) {
    throw FormatException('Run scan --flutter first.');
  }
  final nodes = {for (final n in graph['nodes']) n['id'] as String: n as Row};
  final hints = (graph['flutterHints'] as List).cast<Row>().where(
    (h) => h['file'].startsWith('lib/'),
  );
  final edges = (graph['edges'] as List).cast<Row>();
  final byOwner = <String, List<Row>>{};
  final byType = <String, List<Row>>{};
  final parents = <String, List<String>>{};
  final methods = <(String, String), String>{};
  final screens = <String, List<Row>>{};
  final tests = <String, List<Row>>{};
  final constructors = <String, List<Row>>{};
  final inner = <String, List<Row>>{};
  final result = <Row>[];
  String? parent(String? id) => nodes[id]?['parent'];
  String name(String? id) => nodes[id]?['name'] ?? '';
  for (final n in nodes.values) {
    if (n['kind'] == 'method') methods[(n['parent'], n['name'])] = n['id'];
  }
  for (final h in hints) {
    (byOwner[h['owner']] ??= []).add(h);
    if (h['type'] != null) (byType[h['type']] ??= []).add(h);
  }
  for (final e in edges) {
    final from = nodes[e['from']]!;
    if (['extends', 'implements', 'with'].contains(e['kind'])) {
      (parents[e['from']] ??= []).add(e['to']);
    }
    if (e['kind'] != 'calls') continue;
    final file = from['file'] as String;
    final ref = {...e, 'file': file};
    if (file.startsWith('test/')) {
      (tests[e['to']] ??= []).add(ref);
      continue;
    }
    if (!file.startsWith('lib/')) continue;
    final type = parent(e['from']);
    if (type == null) continue;
    final cls = name(type);
    if (name(parent(e['to'])).endsWith('Cubit') &&
        !cls.endsWith('Cubit') &&
        (file.contains('/screens/') ||
            RegExp(r'(View|Page|Widget|State|Screen)$').hasMatch(cls)) &&
        !RegExp(r'(Bloc|Service|Repository)$').hasMatch(cls) &&
        !file.contains('/cubit/')) {
      (screens[e['to']] ??= []).add(ref);
    }
  }
  List<Row> lookup(Map<String, List<Row>> index, String? id, String kind) => [
    for (final h in index[id] ?? <Row>[])
      if (h['kind'] == kind) h,
  ];
  Row? only(List<Row> xs) => xs.length == 1 ? xs.first : null;
  Set<String> ancestors(String id) {
    final seen = <String>{};
    final q = [id];
    while (q.isNotEmpty) {
      final next = q.removeLast();
      if (seen.add(next)) q.addAll(parents[next] ?? []);
    }
    return seen;
  }

  List<Row> defaults(String cls) => [
    for (final x in ancestors(cls)) ...constructors[x] ?? <Row>[],
  ];
  for (final h in hints) {
    final cls = parent(h['owner']);
    if (cls == null) continue;
    if (h['kind'] == 'default') (constructors[cls] ??= []).add(h);
    if (h['kind'] == 'creation' && nodes[cls]?['kind'] != 'file') {
      (inner[h['type']] ??= []).add(h);
    }
  }
  // Parent construction is a possible UI path, not a runtime navigation claim.
  List<Row> uiPath(String id) {
    final q = <(String, List<Row>)>[(id, [])];
    final seen = <String>{};
    List<Row> fallback = [];
    for (var i = 0; i < q.length; i++) {
      final (cls, path) = q[i];
      if (!seen.add(cls)) continue;
      final route = only(lookup(byType, cls, 'route'));
      if (route != null) return [route, ...path];
      if (name(cls).endsWith('Page') && fallback.isEmpty) {
        fallback = [nodes[cls]!, ...path];
      }
      if (path.length >= 5) continue;
      for (final x in inner[cls] ?? <Row>[]) {
        final up = parent(x['owner']);
        if (up != null &&
            (x['file'].contains('/screens/') || name(up).endsWith('Route'))) {
          q.add((up, [x, ...path]));
        }
      }
    }
    return fallback;
  }

  for (final entry in screens.entries) {
    final start = entry.key;
    final cubit = parent(start)!;
    // Keep the caller paired with its own page even if the entry is shared.
    final origins = [
      for (final e in entry.value)
        {'call': e, 'path': uiPath(parent(e['from'])!)},
    ];
    final ui = [
      for (final origin in origins) ...(origin['path'] as List<Row>),
      ...entry.value,
    ];
    final uiFiles = ui.map((x) => x['file']).toSet();
    final owners = {for (final x in ui) parent(x['owner'] ?? x['from'])};
    final related = {
      for (final id in owners)
        if (id != null) ...ancestors(id),
    };
    final creates = lookup(byType, cubit, 'creation')
        .where(
          (x) =>
              uiFiles.contains(x['file']) ||
              related.contains(parent(x['owner'])),
        )
        .toList();
    void follow(String method, List<Row> bindings, List<String> trail) {
      final cls = parent(method)!;
      if (bindings.isNotEmpty) {
        for (final ep in lookup(byOwner, method, 'endpoint')) {
          final path = only(lookup(byOwner, ep['path'], 'path'));
          final value = ep['value'] ?? path?['value'];
          if (value == null || ep['receiver'] == null) continue;
          final service = parent(ep['target']);
          final base = only(
            defaults(cls)
                .where(
                  (d) =>
                      d['implementation'] == service &&
                      d['param'] == ep['receiver'],
                )
                .toList(),
          );
          if (base == null) continue;
          final getter = only(lookup(byOwner, base['getter'], 'lookup'));
          final reg = only(lookup(byType, service, 'registration'));
          final impl = reg?['implementation'];
          if (service == null ||
              getter?['type'] != service ||
              impl == null ||
              !ancestors(impl).contains(service)) {
            continue;
          }
          final net = methods[(impl as String, name(ep['target']))];
          final verb = only(lookup(byOwner, net, 'verb'));
          if (verb == null) continue;
          result.add({
            'entry': start,
            'ui': ui,
            'origins': origins,
            'constructors': creates,
            'bindings': bindings,
            'endpoint': ep,
            'path': value,
            'verb': verb['value'],
            'literal': path,
            'service': [base, getter, reg],
            'network': verb,
            'tests': [for (final id in trail) ...tests[id] ?? <Row>[]],
          });
        }
      }
      if (trail.length >= 5) return;
      for (final x in lookup(byOwner, method, 'receiver')) {
        final d = only(
          defaults(cls).where((r) => r['field'] == x['field']).toList(),
        );
        final impl = d?['implementation'];
        if (impl == null || !ancestors(impl).contains(parent(x['target']))) {
          continue;
        }
        if (bindings.isEmpty &&
            creates.isNotEmpty &&
            creates.every((a) => a['args'].contains(d!['param']))) {
          continue;
        }
        final target = methods[(impl as String, name(x['target']))];
        if (target != null && !trail.contains(target)) {
          follow(
            target,
            [
              ...bindings,
              {'call': x, 'default': d, 'target': target},
            ],
            [...trail, target],
          );
        }
      }
    }

    follow(start, [], [start]);
  }
  return result;
}
